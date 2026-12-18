import type { PaymentStatus } from '@/generated/prisma/enums';
import type { GatewayOrder } from '@/lib/payments/gateway';

// Status da API de Orders (documentação oficial, "Status de order e transações"):
//  order.status: created | processed | action_required | processing | canceled | failed |
//                refunded | charged_back
// Mapeados para os estados JÁ existentes do site (PaymentStatus), sem criar estados novos.

export type MappedStatus =
  | { kind: 'status'; status: PaymentStatus }
  /** Contestação (chargeback): não há estado equivalente; exige análise da loja. */
  | { kind: 'review'; reason: 'CHARGEBACK' }
  | { kind: 'unknown' };

export function mapGatewayOrderStatus(order: Pick<GatewayOrder, 'status' | 'statusDetail'>): MappedStatus {
  const detail = order.statusDetail ?? '';
  switch (order.status) {
    case 'processed':
      // `accredited` = pago; `partially_refunded` continua pago (reembolso parcial).
      return detail === 'accredited' || detail === 'partially_refunded' || detail === ''
        ? { kind: 'status', status: 'APPROVED' }
        : { kind: 'unknown' };
    case 'created':
    case 'action_required': // waiting_transfer (Pix), waiting_payment, pending_challenge (3DS)...
      return { kind: 'status', status: 'PENDING' };
    case 'processing':      // in_process, in_review, pending_review_manual
      return { kind: 'status', status: 'IN_PROCESS' };
    case 'failed':
      return { kind: 'status', status: 'REJECTED' };
    case 'canceled':        // canceled ou expired
      return { kind: 'status', status: 'CANCELLED' };
    case 'refunded':
      return { kind: 'status', status: 'REFUNDED' };
    case 'charged_back':
      return { kind: 'review', reason: 'CHARGEBACK' };
    default:
      return { kind: 'unknown' };
  }
}

/** `bank_transfer` (Pix) ↔ PIX; `credit_card` ↔ CREDIT_CARD. Qualquer outro tipo é recusado. */
export function gatewayTypeMatches(method: 'PIX' | 'CREDIT_CARD', payment: GatewayOrder['payment']) {
  if (!payment) return false;
  return method === 'PIX'
    ? payment.methodType === 'bank_transfer' && payment.methodId === 'pix'
    : payment.methodType === 'credit_card';
}
