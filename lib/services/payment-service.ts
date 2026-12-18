import { prisma } from '@/lib/db/client';
import { isUniqueViolation } from '@/lib/db/errors';
import { lockOrder } from '@/lib/db/locks';
import { AppError } from '@/lib/errors';
import { enqueueOrderNotice } from '@/lib/services/notification-service';
import { PAYMENT_STATUS_LABEL } from '@/lib/order-status';
import type { Prisma } from '@/generated/prisma/client';
import type { PaymentMethod, PaymentProvider, PaymentStatus } from '@/generated/prisma/enums';

export interface PaymentUpdate {
  provider: PaymentProvider;
  /** Identificador único da notificação/observação (garante processamento uma única vez). */
  eventId: string;
  eventType: string;
  orderCode: string;
  status: PaymentStatus;
  /** Tentativa específica. Sem ele, usa o pagamento mais recente do pedido. */
  paymentId?: string;
  gatewayTransactionId?: string;
  method?: PaymentMethod;
  installments?: number | null;
  failureReason?: string | null;
  confirmedAt?: Date;
  /** Gravado no pagamento (sem dados pessoais nem de cartão). */
  payload?: Prisma.InputJsonValue;
  /** Gravado no registro do evento; padrão: `payload`. */
  eventPayload?: Prisma.InputJsonValue;
}

export type PaymentUpdateResult =
  | { duplicate: true; applied: false }
  | { duplicate: false; applied: true; status: PaymentStatus }
  | { duplicate: false; applied: false; reason: 'UNCHANGED' | 'TRANSITION_NOT_ALLOWED' };

/**
 * Transições permitidas para UMA tentativa de pagamento. Impede regressões causadas por
 * notificações fora de ordem (ex.: "pendente" chegando depois de "aprovado").
 */
const PAYMENT_NEXT: Record<PaymentStatus, readonly PaymentStatus[]> = {
  PENDING: ['IN_PROCESS', 'APPROVED', 'REJECTED', 'CANCELLED'],
  IN_PROCESS: ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'],
  REJECTED: ['APPROVED'],
  CANCELLED: ['APPROVED'],
  APPROVED: ['REFUNDED'],
  REFUNDED: [],
};

export const canPaymentTransition = (from: PaymentStatus, to: PaymentStatus) => PAYMENT_NEXT[from].includes(to);

/** Status do pedido a partir de TODAS as tentativas: um pagamento aprovado prevalece. */
function aggregatePaymentStatus(statuses: PaymentStatus[], latest: PaymentStatus): PaymentStatus {
  if (statuses.includes('APPROVED')) return 'APPROVED';
  if (statuses.includes('REFUNDED')) return 'REFUNDED';
  return latest;
}

/**
 * Aplica uma atualização de pagamento. É idempotente pelo `eventId`: o mesmo evento nunca é
 * aplicado duas vezes, mas um evento cujo processamento falhou pode ser reprocessado.
 * Um pedido só vira CONFIRMADO quando o pagamento fica APROVADO; criar o pedido nunca o paga.
 * Quem chama é responsável por obter o status de uma fonte confiável (a API do gateway).
 */
export async function applyPaymentUpdate(update: PaymentUpdate): Promise<PaymentUpdateResult> {
  const eventKey = { provider_eventId: { provider: update.provider, eventId: update.eventId } };
  try {
    await prisma.paymentWebhookEvent.create({
      data: { provider: update.provider, eventId: update.eventId, eventType: update.eventType, payload: update.eventPayload ?? update.payload ?? {} },
    });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    const previous = await prisma.paymentWebhookEvent.findUnique({ where: eventKey });
    // Já processado com sucesso: nada a fazer. Se falhou antes, tenta de novo.
    if (previous?.processedAt && !previous.processingError) return { duplicate: true, applied: false };
  }

  const markEvent = (processingError: string | null) =>
    prisma.paymentWebhookEvent.update({ where: eventKey, data: { processedAt: new Date(), processingError } });

  const known = await prisma.order.findUnique({ where: { code: update.orderCode }, include: { payments: { orderBy: { createdAt: 'desc' }, select: { id: true } } } });
  const target = update.paymentId ? known?.payments.find((p) => p.id === update.paymentId) : known?.payments[0];
  if (!known || !target) {
    await markEvent('ORDER_NOT_FOUND');
    throw new AppError('ORDER_NOT_FOUND', 'Pedido não encontrado para esta notificação.', 404);
  }

  const paymentData = {
    provider: update.provider,
    ...(update.gatewayTransactionId ? { gatewayTransactionId: update.gatewayTransactionId } : {}),
    ...(update.method ? { method: update.method } : {}),
    ...(update.installments !== undefined ? { installments: update.installments } : {}),
    ...(update.failureReason !== undefined ? { failureReason: update.failureReason } : {}),
    ...(update.payload !== undefined ? { gatewayPayload: update.payload } : {}),
  };

  // As decisões usam o pedido relido com a linha travada: um cancelamento simultâneo não se perde.
  const outcome = await prisma.$transaction(async (tx) => {
    await lockOrder(tx, known.id);
    const order = await tx.order.findUniqueOrThrow({ where: { id: known.id }, include: { payments: true } });
    const payment = order.payments.find((p) => p.id === target.id)!;
    if (payment.status === update.status) {
      await tx.payment.update({ where: { id: payment.id }, data: paymentData });
      return 'UNCHANGED' as const;
    }
    if (!canPaymentTransition(payment.status, update.status)) return 'TRANSITION_NOT_ALLOWED' as const;

    await tx.payment.update({
      where: { id: payment.id },
      data: {
        ...paymentData,
        status: update.status,
        confirmedAt: update.status === 'APPROVED' ? (update.confirmedAt ?? new Date()) : payment.confirmedAt,
      },
    });
    const statuses = order.payments.map((p) => (p.id === payment.id ? update.status : p.status));
    const orderPaymentStatus = aggregatePaymentStatus(statuses, update.status);
    const confirm = orderPaymentStatus === 'APPROVED' && order.status === 'AWAITING_PAYMENT';
    await tx.order.update({
      where: { id: order.id },
      data: {
        paymentStatus: orderPaymentStatus,
        ...(confirm ? { status: 'CONFIRMED' } : {}),
        // Parcelas efetivamente aprovadas (podem diferir da preferência informada no checkout).
        ...(update.status === 'APPROVED' && update.installments ? { installments: update.installments } : {}),
      },
    });
    await tx.orderEvent.create({
      data: {
        orderId: order.id, source: 'PAYMENT', type: 'PAYMENT_STATUS',
        description: `Pagamento: ${PAYMENT_STATUS_LABEL[order.paymentStatus]} → ${PAYMENT_STATUS_LABEL[orderPaymentStatus]}.`,
        ...(confirm ? { fromStatus: 'AWAITING_PAYMENT', toStatus: 'CONFIRMED' } : {}),
      },
    });
    if (update.status === 'APPROVED' && order.status === 'CANCELLED') {
      // Nunca reabre um pedido cancelado: a loja precisa devolver o valor.
      await tx.orderEvent.create({
        data: { orderId: order.id, source: 'PAYMENT', type: 'PAYMENT_ON_CANCELLED_ORDER', description: 'Pagamento aprovado em pedido já cancelado: a loja precisa fazer o estorno.' },
      });
    }
    if (update.status === 'REFUNDED') {
      await tx.orderEvent.create({
        data: { orderId: order.id, source: 'PAYMENT', type: 'PAYMENT_REFUNDED', description: 'Pagamento reembolsado. Verifique a situação do pedido.' },
      });
    }
    if (confirm) await enqueueOrderNotice(tx, order.id, 'PAYMENT_APPROVED');
    return 'APPLIED' as const;
  });
  await markEvent(null);
  if (outcome !== 'APPLIED') return { duplicate: false, applied: false, reason: outcome };
  return { duplicate: false, applied: true, status: update.status };
}

/**
 * Registra uma ocorrência que exige análise da loja (ex.: contestação), uma única vez por
 * `eventId`, sem alterar status.
 */
export async function recordPaymentReview(provider: PaymentProvider, eventId: string, orderId: string, type: string, description: string) {
  try {
    await prisma.paymentWebhookEvent.create({ data: { provider, eventId, eventType: type, payload: {}, processedAt: new Date() } });
  } catch (error) {
    if (isUniqueViolation(error)) return false;
    throw error;
  }
  await prisma.orderEvent.create({ data: { orderId, source: 'PAYMENT', type, description } });
  return true;
}
