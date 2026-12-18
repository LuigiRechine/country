// Contratos da camada de integração com o ERP.
//
// ATENÇÃO: descrevem o formato CANÔNICO usado pelo site, não a API do ERP. Nenhuma URL,
// parâmetro ou campo do ERP real foi assumido. O adaptador real (a ser escrito quando a
// documentação existir) traduz entre este formato e o do ERP.
import { z } from 'zod';

// ─── Resultado padronizado ───────────────────────────────────────────────────

export type ErpErrorCode =
  | 'NOT_CONNECTED'   // nenhum ERP conectado: nada foi enviado nem consultado
  | 'INVALID_REQUEST' // dados rejeitados pela validação local
  | 'REJECTED'        // o ERP recebeu e recusou
  | 'NOT_FOUND'
  | 'UNAVAILABLE'     // falha temporária (rede, timeout): pode tentar de novo
  | 'UNSUPPORTED'
  | 'UNKNOWN';

export type ErpResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: ErpErrorCode; message: string; retryable: boolean; details?: unknown };

export const erpOk = <T>(data: T): ErpResult<T> => ({ ok: true, data });
export const erpFail = (code: ErpErrorCode, message: string, retryable = false, details?: unknown): ErpResult<never> => ({
  ok: false, code, message, retryable, details,
});

export interface ErpCallContext {
  correlationId: string;
  /** Chave estável para o ERP reconhecer reenvios do mesmo pedido. */
  idempotencyKey?: string;
}

// ─── Blocos reutilizáveis ────────────────────────────────────────────────────

const cents = z.number().int().nonnegative();
const optionalString = z.string().max(200).nullish();

export const erpCustomerSchema = z.object({
  name: z.string().min(1).max(120),
  email: z.string().min(3).max(254),
  phone: z.string().max(20).nullish(),
});

export const erpAddressSchema = z.object({
  recipient: z.string().min(1).max(120),
  cep: z.string().regex(/^\d{8}$/),
  street: z.string().min(1).max(120),
  number: z.string().min(1).max(20),
  complement: optionalString,
  district: z.string().min(1).max(80),
  city: z.string().min(1).max(80),
  state: z.string().regex(/^[A-Z]{2}$/),
});

export const erpOrderItemSchema = z.object({
  /** Identificador da linha no site (OrderItem.id). */
  lineRef: z.string().min(1),
  productId: z.number().int().positive().nullable(),
  variantId: z.number().int().positive().nullable(),
  sku: z.string().min(1),
  erpProductId: z.string().nullish(),
  erpVariantId: z.string().nullish(),
  name: z.string().min(1),
  brand: z.string().min(1),
  color: z.string().min(1),
  size: z.string().min(1),
  quantity: z.number().int().positive(),
  unitPriceCents: cents,
  totalCents: cents,
});

export const erpPaymentSchema = z.object({
  method: z.enum(['PIX', 'CREDIT_CARD']),
  status: z.enum(['PENDING', 'IN_PROCESS', 'APPROVED', 'REJECTED', 'CANCELLED', 'REFUNDED']),
  installments: z.number().int().positive().nullish(),
  confirmedAt: z.string().datetime().nullish(),
  /** Identificador da transação no gateway, quando houver. */
  gatewayTransactionId: z.string().nullish(),
});

export const erpTotalsSchema = z.object({
  currency: z.literal('BRL'),
  subtotalCents: cents,
  discountCents: cents,
  /** Nulo enquanto o frete não tem valor definido. */
  shippingCents: cents.nullable(),
  shippingStatus: z.enum(['FREE', 'PAID', 'PENDING_QUOTE']),
  /** Modalidade de envio escolhida (ex.: PAC, SEDEX), quando houver. */
  shippingService: z.string().nullish(),
  totalCents: cents,
});

export const erpOrderPayloadSchema = z
  .object({
    orderCode: z.string().min(1),
    idempotencyKey: z.string().min(1),
    createdAt: z.string().datetime(),
    customer: erpCustomerSchema,
    shippingAddress: erpAddressSchema,
    items: z.array(erpOrderItemSchema).min(1),
    totals: erpTotalsSchema,
    payment: erpPaymentSchema,
  })
  .superRefine((o, ctx) => {
    const sum = o.items.reduce((t, i) => t + i.totalCents, 0);
    if (sum !== o.totals.subtotalCents) ctx.addIssue({ code: 'custom', path: ['totals', 'subtotalCents'], message: 'Subtotal diferente da soma dos itens.' });
    if (o.items.some((i) => i.unitPriceCents * i.quantity !== i.totalCents)) ctx.addIssue({ code: 'custom', path: ['items'], message: 'Total de item inconsistente.' });
    const expected = o.totals.subtotalCents - o.totals.discountCents + (o.totals.shippingCents ?? 0);
    if (expected !== o.totals.totalCents) ctx.addIssue({ code: 'custom', path: ['totals', 'totalCents'], message: 'Total inconsistente com subtotal, desconto e frete.' });
  });

export type ErpOrderPayload = z.infer<typeof erpOrderPayloadSchema>;

// ─── Produtos e estoque ──────────────────────────────────────────────────────

export const erpProductQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
  /** Somente itens alterados depois desta data (ISO 8601). */
  updatedSince: z.string().datetime().optional(),
});
export type ErpProductQuery = z.infer<typeof erpProductQuerySchema>;

export interface ErpProduct {
  erpProductId: string;
  name: string;
  sku?: string | null;
  description?: string | null;
  priceCents?: number | null;
  active?: boolean | null;
  variants?: { erpVariantId: string; sku?: string | null; color?: string | null; size?: string | null }[];
  /** Registro bruto, no formato do ERP, para mapeamentos futuros. */
  raw?: unknown;
}
export interface ErpProductPage { items: ErpProduct[]; page: number; pageSize: number; hasMore: boolean }

export const erpStockRefSchema = z
  .object({
    sku: z.string().min(1).max(100).optional(),
    erpVariantId: z.string().min(1).max(100).optional(),
    erpProductId: z.string().min(1).max(100).optional(),
  })
  .refine((r) => r.sku || r.erpVariantId || r.erpProductId, { message: 'Informe sku, erpVariantId ou erpProductId.' });

export const erpStockQuerySchema = z.object({ items: z.array(erpStockRefSchema).min(1).max(100) });
export type ErpStockQuery = z.infer<typeof erpStockQuerySchema>;

export interface ErpStockItem {
  ref: z.infer<typeof erpStockRefSchema>;
  /** Nulo quando o ERP informa só a disponibilidade, sem quantidade. */
  quantity: number | null;
  availability: 'IN_STOCK' | 'OUT_OF_STOCK' | 'UNKNOWN';
  asOf?: string;
}

// ─── Pedidos: consulta, atualização, cancelamento ────────────────────────────

export interface ErpOrderInfo {
  erpOrderId: string;
  /** Situação no vocabulário do próprio ERP. */
  erpStatus: string;
  /** Situação equivalente no site, quando o adaptador souber mapear. */
  mappedStatus?: 'CONFIRMED' | 'PROCESSING' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED' | null;
  updatedAt?: string;
}

export const erpOrderUpdateSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('payment_status'), paymentStatus: erpPaymentSchema.shape.status, confirmedAt: z.string().datetime().nullish(), gatewayTransactionId: z.string().nullish() }),
  z.object({ type: z.literal('shipping_address'), address: erpAddressSchema }),
  z.object({ type: z.literal('note'), note: z.string().min(1).max(500) }),
]);
export type ErpOrderUpdate = z.infer<typeof erpOrderUpdateSchema>;

export const erpCancellationSchema = z.object({
  orderCode: z.string().min(1),
  erpOrderId: z.string().min(1),
  reason: z.string().trim().min(3).max(300),
});
export type ErpCancellation = z.infer<typeof erpCancellationSchema>;

// ─── Atualizações recebidas do ERP (formato canônico) ────────────────────────

const eventBase = { eventId: z.string().min(8).max(100), occurredAt: z.string().datetime().optional() };

export const erpInboundEventSchema = z.discriminatedUnion('type', [
  z.object({ ...eventBase, type: z.literal('order.accepted'), orderCode: z.string().min(1), erpOrderId: z.string().min(1) }),
  z.object({ ...eventBase, type: z.literal('order.status_changed'), orderCode: z.string().min(1), status: z.enum(['PROCESSING', 'SHIPPED', 'DELIVERED']), note: z.string().max(300).optional() }),
  z.object({ ...eventBase, type: z.literal('order.cancelled'), orderCode: z.string().min(1), reason: z.string().max(300).optional() }),
  z.object({
    ...eventBase,
    type: z.literal('stock.updated'),
    items: z.array(z.object({
      sku: z.string().min(1).optional(),
      erpVariantId: z.string().min(1).optional(),
      quantity: z.number().int().nonnegative().nullable(),
      availability: z.enum(['IN_STOCK', 'OUT_OF_STOCK', 'UNKNOWN']).optional(),
    }).refine((i) => i.sku || i.erpVariantId, { message: 'Informe sku ou erpVariantId.' })).min(1).max(500),
  }),
]);
export type ErpInboundEvent = z.infer<typeof erpInboundEventSchema>;

export const erpInboundBodySchema = z.object({ events: z.array(z.unknown()).min(1).max(100) });
