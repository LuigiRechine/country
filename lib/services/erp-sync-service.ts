import { prisma } from '@/lib/db/client';
import { isUniqueViolation } from '@/lib/db/errors';
import { AppError } from '@/lib/errors';
import { callErp } from '@/lib/erp/gateway';
import {
  erpOrderPayloadSchema, erpOrderUpdateSchema, erpProductQuerySchema, erpStockQuerySchema,
  type ErpInboundEvent, type ErpOrderPayload, type ErpOrderUpdate, type ErpProductPage, type ErpStockItem,
} from '@/lib/erp/contracts';
import { canTransition } from '@/lib/order-status';
import { findOrderByRef, orderInclude, type OrderWithDetails } from '@/lib/services/order-service';
import { getErpAdapter } from '@/lib/erp';
import { lockOrder } from '@/lib/db/locks';
import { cancelOrderTx } from '@/lib/services/order-cancellation';
import { enqueueOrderNotice } from '@/lib/services/notification-service';

/** Reenvio só é permitido para pedidos que realmente ficaram parados em QUEUED. */
const STALE_QUEUE_MS = 5 * 60_000;

export function buildErpOrderPayload(order: OrderWithDetails): ErpOrderPayload {
  // O pagamento que vale é o aprovado (o registro manual criado com o pedido pode continuar pendente).
  const payment = order.payments.find((p) => p.status === 'APPROVED') ?? order.payments[0];
  return erpOrderPayloadSchema.parse({
    orderCode: order.code,
    idempotencyKey: `erp-order-${order.code}`,
    createdAt: order.createdAt.toISOString(),
    customer: { name: order.customerName, email: order.customerEmail, phone: order.customerPhone },
    shippingAddress: {
      recipient: order.shipRecipient, cep: order.shipCep, street: order.shipStreet, number: order.shipNumber,
      complement: order.shipComplement, district: order.shipDistrict, city: order.shipCity, state: order.shipState,
    },
    items: order.items.map((i) => ({
      lineRef: String(i.id), productId: i.productId, variantId: i.variantId, sku: i.sku,
      erpProductId: i.erpProductId, erpVariantId: i.erpVariantId, name: i.productName, brand: i.brandName,
      color: i.color, size: i.size, quantity: i.quantity, unitPriceCents: i.unitPriceCents, totalCents: i.totalCents,
    })),
    totals: {
      currency: 'BRL', subtotalCents: order.subtotalCents, discountCents: order.discountCents,
      shippingCents: order.shippingCents, shippingStatus: order.shippingStatus, shippingService: order.shippingService, totalCents: order.totalCents,
    },
    payment: {
      method: payment?.method ?? order.paymentMethod, status: order.paymentStatus, installments: payment?.installments ?? order.installments,
      confirmedAt: payment?.confirmedAt?.toISOString() ?? null, gatewayTransactionId: payment?.gatewayTransactionId ?? null,
    },
  });
}

async function mustFindOrder(ref: string) {
  const order = await findOrderByRef(ref);
  if (!order) throw new AppError('ORDER_NOT_FOUND', 'Pedido não encontrado.', 404);
  return order;
}

export interface ErpOutcome<T = undefined> {
  ok: boolean;
  /** Estado local do pedido DEPOIS da operação (a fonte de verdade do que realmente aconteceu). */
  order: { code: string; status: string; paymentStatus: string; erpStatus: string; erpOrderId: string | null };
  erp: { adapter: string; mode: string; result: 'sent' | 'already_sent' | 'not_connected' | 'failed' | 'skipped' | 'ok'; code?: string; message?: string };
  data?: T;
}

const summary = (o: OrderWithDetails) => ({ code: o.code, status: o.status, paymentStatus: o.paymentStatus, erpStatus: o.erpStatus, erpOrderId: o.erpOrderId });

/**
 * Envia um pedido ao ERP. Só pedidos com pagamento APROVADO são enviados, e um pedido só é
 * marcado como SENT quando o adaptador confirma o recebimento. É seguro repetir a chamada.
 */
export async function submitOrderToErp(ref: string): Promise<ErpOutcome> {
  const order = await mustFindOrder(ref);
  const adapterInfo = getErpAdapter().info;
  const base = { adapter: adapterInfo.name, mode: adapterInfo.mode };

  if (order.erpStatus === 'SENT') return { ok: true, order: summary(order), erp: { ...base, result: 'already_sent' } };
  if (order.paymentStatus !== 'APPROVED') {
    throw new AppError('PAYMENT_NOT_APPROVED', 'O pedido só pode ser enviado ao ERP depois da confirmação do pagamento.', 409, summary(order));
  }
  if (order.status === 'CANCELLED') throw new AppError('ORDER_CANCELLED', 'Pedido cancelado não é enviado ao ERP.', 409, summary(order));

  // Reserva atômica: apenas UMA chamada concorrente consegue mudar para QUEUED.
  const claimed = await prisma.order.updateMany({
    where: {
      id: order.id,
      OR: [{ erpStatus: { in: ['NOT_SENT', 'FAILED'] } }, { erpStatus: 'QUEUED', updatedAt: { lt: new Date(Date.now() - STALE_QUEUE_MS) } }],
    },
    data: { erpStatus: 'QUEUED', erpAttempts: { increment: 1 } },
  });
  if (claimed.count === 0) {
    const current = await mustFindOrder(order.id);
    if (current.erpStatus === 'SENT') return { ok: true, order: summary(current), erp: { ...base, result: 'already_sent' } };
    throw new AppError('ERP_SYNC_IN_PROGRESS', 'O envio deste pedido ao ERP já está em andamento.', 409, summary(current));
  }

  const payload = buildErpOrderPayload(order);
  const { result } = await callErp<{ erpOrderId: string; erpStatus?: string }>(
    { operation: 'CREATE_ORDER', orderId: order.id, idempotencyKey: payload.idempotencyKey,
      requestSummary: { orderCode: order.code, items: order.items.length, totalCents: order.totalCents },
      summarize: (d) => ({ erpOrderId: d.erpOrderId }) },
    (adapter, ctx) => adapter.createOrder(payload, ctx),
  );

  if (result.ok) {
    const updated = await prisma.$transaction(async (tx) => {
      await tx.orderEvent.create({ data: { orderId: order.id, source: 'ERP', type: 'ERP_ACCEPTED', description: `Pedido recebido pelo ERP (${result.data.erpOrderId}).` } });
      return tx.order.update({
        where: { id: order.id },
        data: { erpStatus: 'SENT', erpOrderId: result.data.erpOrderId, erpSyncedAt: new Date(), erpLastError: null },
        include: orderInclude,
      });
    });
    return { ok: true, order: summary(updated), erp: { ...base, result: 'sent' } };
  }

  // NOT_CONNECTED significa que nada foi tentado: volta para NOT_SENT (e não FAILED).
  const notAttempted = result.code === 'NOT_CONNECTED' || result.code === 'INVALID_REQUEST';
  const updated = await prisma.order.update({
    where: { id: order.id },
    data: { erpStatus: notAttempted ? 'NOT_SENT' : 'FAILED', erpLastError: result.message.slice(0, 500), ...(notAttempted ? { erpAttempts: { decrement: 1 } } : {}) },
    include: orderInclude,
  });
  return {
    ok: false, order: summary(updated),
    erp: { ...base, result: result.code === 'NOT_CONNECTED' ? 'not_connected' : 'failed', code: result.code, message: result.message },
  };
}

export async function getOrderErpState(ref: string) {
  const order = await mustFindOrder(ref);
  const adapterInfo = getErpAdapter().info;
  const local = {
    ...summary(order), erpAttempts: order.erpAttempts, erpSyncedAt: order.erpSyncedAt, erpLastError: order.erpLastError,
  };
  if (!order.erpOrderId) return { local, remote: { available: false as const, reason: 'Pedido ainda não foi enviado ao ERP.' }, adapter: adapterInfo };
  const { result } = await callErp({ operation: 'GET_ORDER', orderId: order.id, requestSummary: { orderCode: order.code } },
    (adapter, ctx) => adapter.getOrder(order.erpOrderId!, ctx));
  return {
    local,
    remote: result.ok ? { available: true as const, ...result.data } : { available: false as const, code: result.code, reason: result.message },
    adapter: adapterInfo,
  };
}

export async function updateOrderInErp(ref: string, update: ErpOrderUpdate): Promise<ErpOutcome> {
  const order = await mustFindOrder(ref);
  const parsed = erpOrderUpdateSchema.parse(update);
  const adapterInfo = getErpAdapter().info;
  const base = { adapter: adapterInfo.name, mode: adapterInfo.mode };
  if (!order.erpOrderId) {
    throw new AppError('ORDER_NOT_IN_ERP', 'O pedido ainda não existe no ERP; envie-o antes de atualizar.', 409, summary(order));
  }
  const { result } = await callErp({ operation: 'UPDATE_ORDER', orderId: order.id, requestSummary: { orderCode: order.code, type: parsed.type } },
    (adapter, ctx) => adapter.updateOrder(order.erpOrderId!, parsed, ctx));
  if (result.ok) {
    await prisma.orderEvent.create({ data: { orderId: order.id, source: 'SITE', type: 'ERP_UPDATE_SENT', description: `Atualização enviada ao ERP (${parsed.type}).` } });
    return { ok: true, order: summary(order), erp: { ...base, result: 'ok' } };
  }
  return { ok: false, order: summary(order), erp: { ...base, result: result.code === 'NOT_CONNECTED' ? 'not_connected' : 'failed', code: result.code, message: result.message } };
}

/**
 * Cancela o pedido no site (sempre) e comunica o ERP quando o pedido já existe lá.
 * Se o ERP não está conectado, o cancelamento local fica registrado e o aviso ao ERP fica pendente.
 */
export async function cancelOrder(ref: string, reason: string): Promise<ErpOutcome> {
  const order = await mustFindOrder(ref);
  const adapterInfo = getErpAdapter().info;
  const base = { adapter: adapterInfo.name, mode: adapterInfo.mode };
  if (order.status !== 'CANCELLED') {
    if (!canTransition(order.status, 'CANCELLED')) {
      throw new AppError('CANCELLATION_NOT_ALLOWED', 'Este pedido não pode mais ser cancelado.', 409, summary(order));
    }
    const result = await prisma.$transaction((tx) => cancelOrderTx(tx, order.id, { reason, source: 'SITE', eventType: 'ORDER_CANCELLED', description: `Pedido cancelado: ${reason}` }));
    if (result === 'refused') throw new AppError('CANCELLATION_NOT_ALLOWED', 'Este pedido não pode mais ser cancelado.', 409, summary(await mustFindOrder(order.id)));
  }
  const fresh = await mustFindOrder(order.id);
  if (!fresh.erpOrderId) return { ok: true, order: summary(fresh), erp: { ...base, result: 'skipped', message: 'O pedido não estava no ERP; cancelamento apenas no site.' } };

  const { result } = await callErp({ operation: 'CANCEL_ORDER', orderId: fresh.id, requestSummary: { orderCode: fresh.code } },
    (adapter, ctx) => adapter.cancelOrder({ orderCode: fresh.code, erpOrderId: fresh.erpOrderId!, reason }, ctx));
  if (result.ok) return { ok: true, order: summary(fresh), erp: { ...base, result: 'ok' } };
  return { ok: false, order: summary(fresh), erp: { ...base, result: result.code === 'NOT_CONNECTED' ? 'not_connected' : 'failed', code: result.code, message: result.message } };
}

export async function listErpProducts(query: unknown) {
  const parsed = erpProductQuerySchema.parse(query);
  return callErp<ErpProductPage>({ operation: 'LIST_PRODUCTS', requestSummary: { page: parsed.page, pageSize: parsed.pageSize, hasSearch: Boolean(parsed.search) }, summarize: (d) => ({ items: d.items.length }) },
    (adapter, ctx) => adapter.listProducts(parsed, ctx));
}

export async function getErpStock(query: unknown) {
  const parsed = erpStockQuerySchema.parse(query);
  return callErp<ErpStockItem[]>({ operation: 'GET_STOCK', requestSummary: { items: parsed.items.length }, summarize: (d) => ({ items: d.length }) },
    (adapter, ctx) => adapter.getStock(parsed, ctx));
}

// ─── Atualizações vindas do ERP ──────────────────────────────────────────────

export type InboundResult = { eventId: string; status: 'applied' | 'duplicate' | 'rejected'; reason?: string };

/** Processa um evento canônico do ERP. Idempotente por `eventId`. */
export async function applyInboundEvent(event: ErpInboundEvent): Promise<InboundResult> {
  try {
    await prisma.erpInboundEvent.create({ data: { eventId: event.eventId, type: event.type, payload: event } });
  } catch (error) {
    if (isUniqueViolation(error)) return { eventId: event.eventId, status: 'duplicate' };
    throw error;
  }
  const finish = async (processingError: string | null): Promise<InboundResult> => {
    await prisma.erpInboundEvent.update({ where: { eventId: event.eventId }, data: { processedAt: new Date(), processingError } });
    return processingError ? { eventId: event.eventId, status: 'rejected', reason: processingError } : { eventId: event.eventId, status: 'applied' };
  };
  const log = (outcome: 'SUCCESS' | 'REJECTED', message: string, orderId?: string) =>
    prisma.erpOperationLog.create({ data: { operation: 'INBOUND_EVENT', outcome, adapter: getErpAdapter().info.name, correlationId: event.eventId, orderId, message, requestSummary: { type: event.type } } });

  if (event.type === 'stock.updated') {
    let unmatched = 0;
    await prisma.$transaction(async (tx) => {
      for (const item of event.items) {
        // Prefere o id do ERP; na primeira vez que ele aparece (ainda não gravado), usa o SKU.
        const variant =
          (item.erpVariantId ? await tx.productVariant.findFirst({ where: { erpVariantId: item.erpVariantId } }) : null) ??
          (item.sku ? await tx.productVariant.findFirst({ where: { sku: item.sku } }) : null);
        if (!variant) { unmatched++; continue; }
        const availability = item.availability ?? (item.quantity === null ? 'UNKNOWN' : item.quantity > 0 ? 'IN_STOCK' : 'OUT_OF_STOCK');
        await tx.productVariant.update({ where: { id: variant.id }, data: { erpQuantity: item.quantity, availability, erpSyncedAt: new Date(), ...(item.erpVariantId ? { erpVariantId: item.erpVariantId } : {}) } });
        await tx.stockMovement.create({ data: { variantId: variant.id, kind: 'ERP_SNAPSHOT', source: 'ERP', quantity: item.quantity ?? 0, appliedToSnapshot: true, erpReference: event.eventId, note: 'Retrato de estoque informado pelo ERP.' } });
      }
    });
    await log('SUCCESS', `Estoque atualizado pelo ERP (${event.items.length - unmatched} de ${event.items.length} itens reconhecidos).`);
    return finish(unmatched ? `${unmatched} item(ns) não reconhecido(s)` : null);
  }

  const order = await prisma.order.findUnique({ where: { code: event.orderCode } });
  if (!order) { await log('REJECTED', 'Pedido não encontrado.'); return finish('ORDER_NOT_FOUND'); }

  if (event.type === 'order.accepted') {
    await prisma.$transaction(async (tx) => {
      await tx.order.update({ where: { id: order.id }, data: { erpOrderId: event.erpOrderId, erpStatus: 'SENT', erpSyncedAt: new Date(), erpLastError: null } });
      await tx.orderEvent.create({ data: { orderId: order.id, source: 'ERP', type: 'ERP_ACCEPTED', description: `ERP confirmou o recebimento do pedido (${event.erpOrderId}).` } });
    });
    await log('SUCCESS', 'Pedido aceito pelo ERP.', order.id);
    return finish(null);
  }

  const target = event.type === 'order.cancelled' ? ('CANCELLED' as const) : event.status;
  const invalid = await prisma.$transaction(async (tx) => {
    await lockOrder(tx, order.id);
    const current = await tx.order.findUniqueOrThrow({ where: { id: order.id }, select: { status: true } });
    if (!canTransition(current.status, target)) return { refused: current.status };
    await tx.order.update({
      where: { id: order.id },
      data: { status: target, erpSyncedAt: new Date(), ...(target === 'CANCELLED' ? { cancelledAt: new Date(), cancelReason: ('reason' in event && event.reason) || 'Cancelado pelo ERP' } : {}) },
    });
    await tx.orderEvent.create({ data: { orderId: order.id, source: 'ERP', type: 'ERP_STATUS', description: ('note' in event && event.note) || `ERP informou: ${target}.`, fromStatus: current.status, toStatus: target } });
    if (target === 'CANCELLED') await enqueueOrderNotice(tx, order.id, 'ORDER_CANCELLED');
    if (target === 'SHIPPED') await enqueueOrderNotice(tx, order.id, 'ORDER_SHIPPED');
    return null;
  });
  if (invalid) {
    await log('REJECTED', `Transição inválida ${invalid.refused} → ${target}.`, order.id);
    return finish(`INVALID_TRANSITION:${invalid.refused}->${target}`);
  }
  await log('SUCCESS', `Status atualizado pelo ERP: ${target}.`, order.id);
  return finish(null);
}
