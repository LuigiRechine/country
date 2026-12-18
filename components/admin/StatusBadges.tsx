import type { ErpSyncStatus, OrderStatus, PaymentStatus } from '@/generated/prisma/enums';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL } from '@/lib/order-status';

const ORDER_TONE: Record<OrderStatus, BadgeTone> = {
  AWAITING_PAYMENT: 'neutral',
  CONFIRMED: 'warning',
  PROCESSING: 'info',
  SHIPPED: 'info',
  DELIVERED: 'success',
  CANCELLED: 'danger',
};

/** No painel, "Pedido confirmado" (pago) é o que espera a validação do lojista. */
const ADMIN_ORDER_LABEL: Partial<Record<OrderStatus, string>> = { CONFIRMED: 'Pago, aguardando validação' };

const PAYMENT_TONE: Record<PaymentStatus, BadgeTone> = {
  PENDING: 'neutral',
  IN_PROCESS: 'info',
  APPROVED: 'success',
  REJECTED: 'danger',
  CANCELLED: 'danger',
  REFUNDED: 'warning',
};

export const ERP_STATUS_LABEL: Record<ErpSyncStatus, string> = {
  NOT_SENT: 'Não enviado',
  QUEUED: 'Enviando',
  SENT: 'Enviado ao sistema',
  FAILED: 'Falha no envio',
};

const ERP_TONE: Record<ErpSyncStatus, BadgeTone> = { NOT_SENT: 'neutral', QUEUED: 'info', SENT: 'success', FAILED: 'danger' };

export const OrderStatusBadge = ({ status }: { status: OrderStatus }) => (
  <Badge tone={ORDER_TONE[status]}>{ADMIN_ORDER_LABEL[status] ?? ORDER_STATUS_LABEL[status]}</Badge>
);

export const PaymentStatusBadge = ({ status }: { status: PaymentStatus }) => (
  <Badge tone={PAYMENT_TONE[status]}>{PAYMENT_STATUS_LABEL[status]}</Badge>
);

export const ErpStatusBadge = ({ status }: { status: ErpSyncStatus }) => <Badge tone={ERP_TONE[status]}>{ERP_STATUS_LABEL[status]}</Badge>;
