// Cancela pedidos não pagos depois do prazo (RN-021).
import { prisma } from '@/lib/db/client';
import { closeOpenPaymentAttempts } from '@/lib/services/online-payment-service';
import { cancelOrderTx } from '@/lib/services/order-cancellation';

export type ExpiryOutcome = 'expired' | 'paid' | 'waiting' | 'skipped';

const BLOCKING = ['APPROVED', 'IN_PROCESS'];

/**
 * Ordem importante: primeiro encerra a cobrança no serviço de pagamento (conferindo se não foi
 * paga), só depois cancela o pedido. Se não der para confirmar, o pedido fica para a próxima vez.
 */
export async function expireOrder(orderId: string): Promise<ExpiryOutcome> {
  const overdue = await prisma.order.count({ where: { id: orderId, status: 'AWAITING_PAYMENT', paymentDueAt: { lte: new Date() } } });
  if (!overdue) return 'skipped';
  const attempts = await closeOpenPaymentAttempts(orderId);
  if (attempts === 'paid') return 'paid';
  if (attempts !== 'closed') return 'waiting';

  const result = await prisma.$transaction((tx) => cancelOrderTx(tx, orderId, {
    reason: 'Pagamento não identificado dentro do prazo.', source: 'SYSTEM', eventType: 'ORDER_EXPIRED',
    description: 'Pedido cancelado automaticamente: o pagamento não foi identificado dentro do prazo.',
    onlyIf: (o) => o.status === 'AWAITING_PAYMENT' && o.paymentDueAt !== null && o.paymentDueAt.getTime() <= Date.now()
      && !BLOCKING.includes(o.paymentStatus) && !o.payments.some((p) => BLOCKING.includes(p.status)),
  }));
  return result === 'cancelled' ? 'expired' : 'skipped';
}

export async function expireOverdueOrders({ limit = 20 }: { limit?: number } = {}): Promise<Record<ExpiryOutcome, number>> {
  const summary: Record<ExpiryOutcome, number> = { expired: 0, paid: 0, waiting: 0, skipped: 0 };
  const overdue = await prisma.order.findMany({
    // Pagamento em análise não vence: a resposta ainda vai chegar (ou a loja precisa decidir).
    where: { status: 'AWAITING_PAYMENT', paymentDueAt: { lte: new Date() }, paymentStatus: { notIn: ['APPROVED', 'IN_PROCESS'] } },
    orderBy: { paymentDueAt: 'asc' }, take: limit, select: { id: true, code: true },
  });
  for (const order of overdue) {
    try { summary[await expireOrder(order.id)]++; } catch (error) {
      // Um pedido com problema não impede os outros.
      console.error(`[prazo] falha ao expirar ${order.code}`, error instanceof Error ? error.name : 'erro');
      summary.waiting++;
    }
  }
  return summary;
}
