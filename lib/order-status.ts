import type { OrderStatus } from '@/generated/prisma/enums';

const NEXT: Record<OrderStatus, readonly OrderStatus[]> = {
  AWAITING_PAYMENT: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['PROCESSING', 'CANCELLED'],
  PROCESSING: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

export const canTransition = (from: OrderStatus, to: OrderStatus) => NEXT[from].includes(to);

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  AWAITING_PAYMENT: 'Aguardando pagamento',
  CONFIRMED: 'Pedido confirmado',
  PROCESSING: 'Em preparação',
  SHIPPED: 'Enviado',
  DELIVERED: 'Entregue',
  CANCELLED: 'Cancelado',
};

export const PAYMENT_STATUS_LABEL = {
  PENDING: 'Pendente',
  IN_PROCESS: 'Em análise',
  APPROVED: 'Pago',
  REJECTED: 'Recusado',
  CANCELLED: 'Cancelado',
  REFUNDED: 'Reembolsado',
} as const;

export const PAYMENT_METHOD_LABEL = { PIX: 'PIX', CREDIT_CARD: 'Cartão de crédito' } as const;
