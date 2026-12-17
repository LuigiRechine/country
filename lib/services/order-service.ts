import { randomInt } from 'node:crypto';
import { prisma } from '@/lib/db/client';
import { isUniqueViolation } from '@/lib/db/errors';
import { AppError } from '@/lib/errors';
import { COMMERCE } from '@/config/commerce';
import { orderTotals } from '@/lib/pricing';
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

/**
 * Registra um pedido a partir do carrinho. Preços, descontos e frete são SEMPRE recalculados
 * aqui, com o catálogo do banco e as regras de config/commerce.ts: o navegador só informa
 * produto, cor, tamanho e quantidade. Criar o pedido NÃO o torna pago nem o envia ao ERP.
 */
export async function createOrder(userId: string, input: CreateOrderInput) {
  const existing = await prisma.order.findUnique({
    where: { userId_idempotencyKey: { userId, idempotencyKey: input.idempotencyKey } },
    include: orderInclude,
  });
  if (existing) return { order: existing, duplicate: true as const };

  if (!COMMERCE.paymentMethods.includes(toPaymentMethodKey(input.paymentMethod))) {
    throw new AppError('PAYMENT_METHOD_UNAVAILABLE', 'Forma de pagamento indisponível.', 422);
  }

  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const address = await prisma.address.findFirst({ where: { id: input.addressId, userId } });
  if (!address) throw new AppError('ADDRESS_NOT_FOUND', 'Endereço de entrega não encontrado.', 404);

  // Junta linhas repetidas do mesmo produto/cor/tamanho.
  const wanted = new Map<string, { productId: number; color: string; size: string; quantity: number }>();
  for (const item of input.items) {
    const key = `${item.productId}|${item.color}|${item.size}`;
    const current = wanted.get(key);
    wanted.set(key, { ...item, quantity: Math.min(MAX_QUANTITY, (current?.quantity ?? 0) + item.quantity) });
  }

  const variants = await prisma.productVariant.findMany({
    where: { OR: [...wanted.values()].map((w) => ({ productId: w.productId, color: w.color, size: w.size })) },
    include: { product: { include: { brand: true } } },
  });

  const lines = [...wanted.values()].map((w) => {
    const variant = variants.find((v) => v.productId === w.productId && v.color === w.color && v.size === w.size);
    const sellable = variant && variant.active && variant.product.active && variant.availability !== 'OUT_OF_STOCK';
    return { w, variant: sellable ? variant : null };
  });
  const unavailable = lines.filter((l) => !l.variant).map((l) => ({ productId: l.w.productId, color: l.w.color, size: l.w.size }));
  if (unavailable.length) {
    throw new AppError('ITEM_UNAVAILABLE', 'Alguns itens do carrinho não estão mais disponíveis.', 422, { items: unavailable });
  }

  const priced = lines.map(({ w, variant }) => {
    const v = variant!;
    return { w, v, unitPriceCents: v.product.priceCents, totalCents: v.product.priceCents * w.quantity };
  });
  const subtotalCents = priced.reduce((t, l) => t + l.totalCents, 0);
  const totals = orderTotals(subtotalCents, toPaymentMethodKey(input.paymentMethod));
  const installments = input.paymentMethod === 'CREDIT_CARD' ? (input.installments ?? 1) : null;

  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const order = await prisma.$transaction(async (tx) => {
        const created = await tx.order.create({
          data: {
            code: generateOrderCode(),
            userId,
            subtotalCents,
            discountCents: totals.discountCents,
            shippingStatus: { free: 'FREE', paid: 'PAID', pending: 'PENDING_QUOTE' }[totals.shipping.status] as 'FREE' | 'PAID' | 'PENDING_QUOTE',
            shippingCents: totals.shipping.amountCents,
            totalCents: totals.totalCents,
            paymentMethod: input.paymentMethod,
            installments,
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
            items: {
              create: priced.map(({ w, v, unitPriceCents, totalCents }) => ({
                productId: v.productId,
                variantId: v.id,
                productName: v.product.name,
                brandName: v.product.brand.name,
                color: w.color,
                size: w.size,
                sku: v.sku,
                erpProductId: v.product.erpProductId,
                erpVariantId: v.erpVariantId,
                unitPriceCents,
                quantity: w.quantity,
                totalCents,
              })),
            },
            // Pagamento criado como PENDENTE; só passa a APPROVED por confirmação do gateway.
            payments: {
              create: { provider: 'MANUAL', method: input.paymentMethod, status: 'PENDING', amountCents: totals.totalCents, installments },
            },
            events: { create: { source: 'CUSTOMER', type: 'ORDER_CREATED', description: 'Pedido registrado pelo cliente. Aguardando pagamento.', toStatus: 'AWAITING_PAYMENT' } },
          },
          include: orderInclude,
        });
        // Registro informativo: NÃO altera o estoque do ERP nem o retrato local.
        await tx.stockMovement.createMany({
          data: priced.map(({ w, v }) => ({
            variantId: v.id, kind: 'SITE_ORDER_PLACED' as const, source: 'SITE' as const,
            quantity: w.quantity, orderId: created.id, note: `Pedido ${created.code} registrado no site.`,
          })),
        });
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
      if (winner) return { order: winner, duplicate: true as const };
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
