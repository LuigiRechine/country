import { prisma } from '@/lib/db/client';
import { isUniqueViolation } from '@/lib/db/errors';
import { AppError } from '@/lib/errors';
import type { Prisma } from '@/generated/prisma/client';
import type { PaymentMethod, PaymentProvider, PaymentStatus } from '@/generated/prisma/enums';

export interface PaymentUpdate {
  provider: PaymentProvider;
  /** Identificador único da notificação (garante processamento uma única vez). */
  eventId: string;
  eventType: string;
  orderCode: string;
  status: PaymentStatus;
  gatewayTransactionId?: string;
  method?: PaymentMethod;
  confirmedAt?: Date;
  payload?: Prisma.InputJsonValue;
}

/**
 * Aplica uma notificação de pagamento (ex.: webhook do gateway). É idempotente.
 * Um pedido só vira CONFIRMADO quando o pagamento fica APROVADO; criar o pedido nunca o paga.
 * Ainda não há endpoint público: o Mercado Pago será ligado a este serviço em outra etapa.
 */
export async function applyPaymentUpdate(update: PaymentUpdate) {
  try {
    await prisma.paymentWebhookEvent.create({
      data: { provider: update.provider, eventId: update.eventId, eventType: update.eventType, payload: update.payload ?? {} },
    });
  } catch (error) {
    if (isUniqueViolation(error)) return { duplicate: true as const, applied: false as const };
    throw error;
  }

  const markEvent = (processingError: string | null) =>
    prisma.paymentWebhookEvent.update({
      where: { provider_eventId: { provider: update.provider, eventId: update.eventId } },
      data: { processedAt: new Date(), processingError },
    });

  const order = await prisma.order.findUnique({ where: { code: update.orderCode }, include: { payments: { orderBy: { createdAt: 'desc' }, take: 1 } } });
  const payment = order?.payments[0];
  if (!order || !payment) {
    await markEvent('ORDER_NOT_FOUND');
    throw new AppError('ORDER_NOT_FOUND', 'Pedido não encontrado para esta notificação.', 404);
  }

  await prisma.$transaction(async (tx) => {
    await tx.payment.update({
      where: { id: payment.id },
      data: {
        provider: update.provider,
        status: update.status,
        ...(update.gatewayTransactionId ? { gatewayTransactionId: update.gatewayTransactionId } : {}),
        ...(update.method ? { method: update.method } : {}),
        confirmedAt: update.status === 'APPROVED' ? (update.confirmedAt ?? new Date()) : payment.confirmedAt,
        gatewayPayload: update.payload,
      },
    });
    const confirm = update.status === 'APPROVED' && order.status === 'AWAITING_PAYMENT';
    await tx.order.update({
      where: { id: order.id },
      data: { paymentStatus: update.status, ...(confirm ? { status: 'CONFIRMED' } : {}) },
    });
    await tx.orderEvent.create({
      data: {
        orderId: order.id, source: 'PAYMENT', type: 'PAYMENT_STATUS',
        description: `Pagamento: ${order.paymentStatus} → ${update.status}.`,
        ...(confirm ? { fromStatus: 'AWAITING_PAYMENT', toStatus: 'CONFIRMED' } : {}),
      },
    });
  });
  await markEvent(null);
  return { duplicate: false as const, applied: true as const };
}
