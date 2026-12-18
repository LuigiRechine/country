import { createHash, randomInt } from 'node:crypto';
import { prisma } from '@/lib/db/client';
import { isUniqueViolation } from '@/lib/db/errors';
import { AppError } from '@/lib/errors';
import { onlinePaymentEnabled } from '@/lib/payments';
import { enqueueOrderNotice } from '@/lib/services/notification-service';
import { COMMERCE } from '@/config/commerce';
import { orderTotals } from '@/lib/pricing';
import { remainingForFreeShipping } from '@/lib/shipping';
import { calculateShipping, type ShippingCalculation } from '@/lib/shipping/calculate';
import { MAX_QUANTITY } from '@/lib/cart';
import type { CreateOrderInput } from '@/lib/validation/order';
import type { Prisma } from '@/generated/prisma/client';
import type { PaymentMethod } from '@/generated/prisma/enums';

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTVWXYZ23456789'; // sem caracteres ambíguos (0/O, 1/I/L)

export function generateOrderCode() {
  let code = '';
  for (let i = 0; i < 8; i++) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return `EC-${code}`;
}

export const orderInclude = {
  items: { orderBy: { id: 'asc' } },
  payments: { orderBy: { createdAt: 'desc' } },
} satisfies Prisma.OrderInclude;

export type OrderWithDetails = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

const toPaymentMethodKey = (m: PaymentMethod) => (m === 'PIX' ? 'pix' : 'card');

export interface PricedLine {
  productId: number;
  variantId: number;
  color: string;
  size: string;
  quantity: number;
  sku: string;
  name: string;
  brand: string;
  erpProductId: string | null;
  erpVariantId: string | null;
  unitPriceCents: number;
  totalCents: number;
}

export interface OrderQuote {
  lines: PricedLine[];
  subtotalCents: number;
  discountCents: number;
  shipping: ShippingCalculation;
  /** Subtotal - desconto + frete. Com frete pendente, o total NÃO inclui o frete. */
  totalCents: number;
  /** Falso enquanto o frete estiver pendente: o total ainda pode mudar. */
  totalIsFinal: boolean;
  remainingForFreeShippingCents: number;
  paymentMethod: PaymentMethod;
  installments: number | null;
}

export interface QuoteInput {
  items: CreateOrderInput['items'];
  paymentMethod: PaymentMethod;
  installments?: number;
  /** CEP de destino, se já conhecido (vem do endereço escolhido). */
  destinationCep?: string;
  /** UF de destino (do endereço escolhido): decide o frete grátis. */
  destinationState?: string;
  /** Modalidade de envio escolhida pelo cliente. */
  shippingServiceId?: CreateOrderInput['shippingServiceId'];
}

/** Junta linhas repetidas do mesmo produto, cor e tamanho. */
function mergeItems(items: CreateOrderInput['items']) {
  const wanted = new Map<string, { productId: number; color: string; size: string; quantity: number }>();
  for (const item of items) {
    const key = `${item.productId}|${item.color}|${item.size}`;
    const current = wanted.get(key);
    wanted.set(key, { productId: item.productId, color: item.color, size: item.size, quantity: Math.min(MAX_QUANTITY, (current?.quantity ?? 0) + item.quantity) });
  }
  return [...wanted.values()];
}

/**
 * ÚNICA fonte dos valores de um pedido, usada tanto pela prévia do checkout quanto pela
 * criação do pedido. Preços vêm do banco, desconto e frete das regras em config/commerce.ts e
 * dos serviços de frete; nada que o navegador envie (preço, desconto, frete) é considerado.
 */
export async function quoteOrder(input: QuoteInput): Promise<OrderQuote> {
  if (!COMMERCE.paymentMethods.includes(toPaymentMethodKey(input.paymentMethod))) {
    throw new AppError('PAYMENT_METHOD_UNAVAILABLE', 'Forma de pagamento indisponível.', 422);
  }
  const wanted = mergeItems(input.items);
  const variants = await prisma.productVariant.findMany({
    where: { OR: wanted.map((w) => ({ productId: w.productId, color: w.color, size: w.size })) },
    include: { product: { include: { brand: true, category: true } } },
  });

  const resolved = wanted.map((w) => {
    const variant = variants.find((v) => v.productId === w.productId && v.color === w.color && v.size === w.size);
    const sellable = variant && variant.active && variant.product.active && variant.availability !== 'OUT_OF_STOCK';
    return { w, variant: sellable ? variant : null };
  });
  const unavailable = resolved.filter((l) => !l.variant).map((l) => ({ productId: l.w.productId, color: l.w.color, size: l.w.size }));
  if (unavailable.length) {
    throw new AppError('ITEM_UNAVAILABLE', 'Alguns itens do carrinho não estão mais disponíveis.', 422, { items: unavailable });
  }

  const lines: PricedLine[] = resolved.map(({ w, variant }) => {
    const v = variant!;
    return {
      productId: v.productId, variantId: v.id, color: w.color, size: w.size, quantity: w.quantity, sku: v.sku,
      name: v.product.name, brand: v.product.brand.name, erpProductId: v.product.erpProductId, erpVariantId: v.erpVariantId,
      unitPriceCents: v.product.priceCents, totalCents: v.product.priceCents * w.quantity,
    };
  });
  const subtotalCents = lines.reduce((t, l) => t + l.totalCents, 0);

  const shipping = await calculateShipping({
    subtotalCents,
    destinationCep: input.destinationCep,
    destinationState: input.destinationState,
    serviceId: input.shippingServiceId,
    items: resolved.map(({ w, variant }) => ({
      productId: w.productId, variantId: variant!.id, quantity: w.quantity, unitPriceCents: variant!.product.priceCents,
      category: variant!.product.category.name,
      weightGrams: variant!.product.weightGrams, lengthMm: variant!.product.lengthMm,
      widthMm: variant!.product.widthMm, heightMm: variant!.product.heightMm,
    })),
  });
  const totals = orderTotals(subtotalCents, toPaymentMethodKey(input.paymentMethod), shipping.quote);

  return {
    lines,
    subtotalCents,
    discountCents: totals.discountCents,
    shipping,
    totalCents: totals.totalCents,
    totalIsFinal: shipping.quote.status !== 'pending',
    remainingForFreeShippingCents: remainingForFreeShipping(subtotalCents),
    paymentMethod: input.paymentMethod,
    installments: input.paymentMethod === 'CREDIT_CARD' ? (input.installments ?? 1) : null,
  };
}

/** Resumo do conteúdo do pedido: a mesma chave de idempotência com outro conteúdo é um erro. */
export function requestHash(input: CreateOrderInput) {
  const items = mergeItems(input.items).sort((a, b) => `${a.productId}|${a.color}|${a.size}`.localeCompare(`${b.productId}|${b.color}|${b.size}`));
  const installments = input.paymentMethod === 'CREDIT_CARD' ? (input.installments ?? 1) : null;
  return createHash('sha256').update(JSON.stringify({ items, addressId: input.addressId, method: input.paymentMethod, installments, shipping: input.shippingServiceId ?? null })).digest('hex');
}

/**
 * Registra um pedido a partir do carrinho. Os valores são SEMPRE recalculados aqui (ver
 * quoteOrder). Criar o pedido NÃO o torna pago nem o envia ao ERP. Com frete pendente, o pedido
 * é gravado como PENDING_QUOTE (nunca como frete grátis) e a loja confirma o valor depois.
 */
export async function createOrder(userId: string, input: CreateOrderInput) {
  const hash = requestHash(input);
  const existing = await prisma.order.findUnique({
    where: { userId_idempotencyKey: { userId, idempotencyKey: input.idempotencyKey } },
    include: orderInclude,
  });
  if (existing) {
    if (existing.requestHash && existing.requestHash !== hash) {
      throw new AppError('IDEMPOTENCY_KEY_REUSED', 'Esta tentativa de pedido já foi usada com outro conteúdo. Recarregue a página e tente novamente.', 409);
    }
    return { order: existing, duplicate: true as const };
  }

  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  // Só aceita endereço do PRÓPRIO cliente.
  const address = await prisma.address.findFirst({ where: { id: input.addressId, userId } });
  if (!address) throw new AppError('ADDRESS_NOT_FOUND', 'Endereço de entrega não encontrado.', 404);

  const quote = await quoteOrder({
    items: input.items, paymentMethod: input.paymentMethod, installments: input.installments,
    destinationCep: address.cep, destinationState: address.state, shippingServiceId: input.shippingServiceId,
  });
  if (quote.shipping.requestedServiceUnavailable) {
    throw new AppError('SHIPPING_OPTION_UNAVAILABLE', 'A modalidade de envio escolhida não está disponível para este endereço. Confira o frete e tente novamente.', 409);
  }
  const shippingStatus = { free: 'FREE', paid: 'PAID', pending: 'PENDING_QUOTE' }[quote.shipping.quote.status] as 'FREE' | 'PAID' | 'PENDING_QUOTE';

  // Prazo só quando dá para pagar pelo site agora. Frete a calcular ou pagamento combinado pelo
  // WhatsApp dependem da loja, então não vencem sozinhos.
  const paymentDueAt = shippingStatus !== 'PENDING_QUOTE' && onlinePaymentEnabled()
    ? new Date(Date.now() + COMMERCE.paymentDeadlineHours * 60 * 60_000)
    : null;

  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const order = await prisma.$transaction(async (tx) => {
        const created = await tx.order.create({
          data: {
            code: generateOrderCode(),
            userId,
            subtotalCents: quote.subtotalCents,
            discountCents: quote.discountCents,
            shippingStatus,
            shippingCents: quote.shipping.quote.amountCents,
            shippingProvider: quote.shipping.decidedBy,
            shippingService: quote.shipping.service,
            shippingDaysMin: quote.shipping.estimatedDays?.min ?? null,
            shippingDaysMax: quote.shipping.estimatedDays?.max ?? null,
            totalCents: quote.totalCents,
            paymentMethod: input.paymentMethod,
            installments: quote.installments,
            paymentDueAt,
            customerName: user.name,
            customerEmail: user.email,
            customerPhone: user.phone,
            addressId: address.id,
            shipRecipient: address.recipient,
            shipCep: address.cep,
            shipStreet: address.street,
            shipNumber: address.number,
            shipComplement: address.complement,
            shipDistrict: address.district,
            shipCity: address.city,
            shipState: address.state,
            idempotencyKey: input.idempotencyKey,
            requestHash: hash,
            items: {
              create: quote.lines.map((l) => ({
                productId: l.productId, variantId: l.variantId, productName: l.name, brandName: l.brand,
                color: l.color, size: l.size, sku: l.sku, erpProductId: l.erpProductId, erpVariantId: l.erpVariantId,
                unitPriceCents: l.unitPriceCents, quantity: l.quantity, totalCents: l.totalCents,
              })),
            },
            // Pagamento criado como PENDENTE; só passa a APPROVED por confirmação do gateway.
            payments: {
              create: { provider: 'MANUAL', method: input.paymentMethod, status: 'PENDING', amountCents: quote.totalCents, installments: quote.installments },
            },
            events: {
              create: [
                { source: 'CUSTOMER', type: 'ORDER_CREATED', description: 'Pedido registrado pelo cliente. Aguardando pagamento.', toStatus: 'AWAITING_PAYMENT' },
                ...(shippingStatus === 'PENDING_QUOTE'
                  ? [{ source: 'SITE' as const, type: 'SHIPPING_PENDING', description: 'Frete a calcular: o valor final será confirmado pela equipe da loja.' }]
                  : []),
              ],
            },
          },
          include: orderInclude,
        });
        // Registro informativo: NÃO altera o estoque do ERP nem o retrato local.
        await tx.stockMovement.createMany({
          data: quote.lines.map((l) => ({
            variantId: l.variantId, kind: 'SITE_ORDER_PLACED' as const, source: 'SITE' as const,
            quantity: l.quantity, orderId: created.id, note: `Pedido ${created.code} registrado no site.`,
          })),
        });
        await enqueueOrderNotice(tx, created.id, 'ORDER_RECEIVED');
        return created;
      });
      return { order, duplicate: false as const };
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      // Mesma chave de idempotência em requisições simultâneas: devolve o pedido já criado.
      const winner = await prisma.order.findUnique({
        where: { userId_idempotencyKey: { userId, idempotencyKey: input.idempotencyKey } },
        include: orderInclude,
      });
      if (winner) {
        if (winner.requestHash && winner.requestHash !== hash) {
          throw new AppError('IDEMPOTENCY_KEY_REUSED', 'Esta tentativa de pedido já foi usada com outro conteúdo. Recarregue a página e tente novamente.', 409);
        }
        return { order: winner, duplicate: true as const };
      }
      // Senão foi colisão do código do pedido: tenta outro.
    }
  }
  throw new AppError('ORDER_CODE_COLLISION', 'Não foi possível gerar o pedido. Tente novamente.', 500);
}

export const listOrdersForUser = (userId: string) =>
  prisma.order.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, include: orderInclude, take: 100 });

export const findOrderForUser = (userId: string, code: string) =>
  prisma.order.findFirst({ where: { userId, code }, include: { ...orderInclude, events: { orderBy: { createdAt: 'asc' } } } });

/** Busca por id interno ou código público. */
export const findOrderByRef = (ref: string) =>
  prisma.order.findFirst({ where: { OR: [{ id: ref }, { code: ref }] }, include: orderInclude });
