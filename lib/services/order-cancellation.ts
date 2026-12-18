import { canTransition } from '@/lib/order-status';
import { lockOrder } from '@/lib/db/locks';
import { enqueueOrderNotice } from '@/lib/services/notification-service';
import type { Prisma } from '@/generated/prisma/client';
import type { OrderEventSource, OrderStatus } from '@/generated/prisma/enums';

interface CancelInput {
  reason: string;
  source: OrderEventSource;
  eventType: 'ORDER_CANCELLED' | 'ORDER_EXPIRED';
  description: string;
  /** Condição extra, conferida com o pedido travado. */
  onlyIf?: (order: { status: OrderStatus; paymentStatus: string; paymentDueAt: Date | null; payments: { status: string }[] }) => boolean;
}

/**
 * Cancela o pedido dentro de uma transação, com a linha travada. Devolve o que aconteceu:
 * `cancelled`, `already` (já estava cancelado) ou `refused` (a situação não permite mais).
 */
export async function cancelOrderTx(tx: Prisma.TransactionClient, orderId: string, input: CancelInput): Promise<'cancelled' | 'already' | 'refused'> {
  await lockOrder(tx, orderId);
  const order = await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true, payments: { select: { status: true } } } });
  if (order.status === 'CANCELLED') return 'already';
  if (!canTransition(order.status, 'CANCELLED') || (input.onlyIf && !input.onlyIf(order))) return 'refused';

  await tx.order.update({ where: { id: orderId }, data: { status: 'CANCELLED', cancelledAt: new Date(), cancelReason: input.reason, ...(order.paymentStatus === 'PENDING' ? { paymentStatus: 'CANCELLED' } : {}) } });
  // O registro manual criado com o pedido deixa de esperar pagamento.
  await tx.payment.updateMany({ where: { orderId, provider: 'MANUAL', status: 'PENDING' }, data: { status: 'CANCELLED' } });
  await tx.orderEvent.create({ data: { orderId, source: input.source, type: input.eventType, description: input.description, fromStatus: order.status, toStatus: 'CANCELLED' } });
  // Registro informativo; o estoque oficial continua sendo o do ERP.
  await tx.stockMovement.createMany({
    data: order.items.filter((i) => i.variantId).map((i) => ({
      variantId: i.variantId!, kind: 'SITE_ORDER_CANCELLED' as const, source: 'SITE' as const, quantity: i.quantity, orderId,
      note: `Pedido ${order.code} cancelado no site.`,
    })),
  });
  await enqueueOrderNotice(tx, orderId, input.eventType);
  return 'cancelled';
}
