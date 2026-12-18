// Painel da loja: consulta e ações do lojista sobre os pedidos.
// Fluxo definido pelo usuário (2026-12-18): a venda do site NÃO vai sozinha ao sistema da loja.
// O lojista valida o pedido pago no painel; a validação passa o pedido para "Em preparação"
// e só então ele é enviado ao sistema da loja (ERP), que baixa o estoque e emite a nota.
// Toda função aqui assume que quem chama já conferiu o papel ADMIN (requireAdmin).
import { prisma } from '@/lib/db/client';
import { AppError } from '@/lib/errors';
import type { Prisma } from '@/generated/prisma/client';
import { cancelOrder, submitOrderToErp, type ErpOutcome } from '@/lib/services/erp-sync-service';
import { closeOpenPaymentAttempts } from '@/lib/services/online-payment-service';

export const ADMIN_PAGE_SIZE = 20;

/** Eventos que pedem atenção do lojista (gravados pelo fluxo de pagamento). */
export const ALERT_EVENT_TYPES = ['PAYMENT_DIVERGENCE', 'PAYMENT_CHARGEBACK', 'PAYMENT_ON_CANCELLED_ORDER'] as const;

export const ADMIN_ORDER_VIEWS = {
  validar: { label: 'Para validar', where: { status: 'CONFIRMED', paymentStatus: 'APPROVED' } },
  'envio-pendente': { label: 'Envio ao sistema pendente', where: { status: 'PROCESSING', erpStatus: { in: ['NOT_SENT', 'QUEUED', 'FAILED'] } } },
  'aguardando-pagamento': { label: 'Aguardando pagamento', where: { status: 'AWAITING_PAYMENT' } },
  'em-preparacao': { label: 'Em preparação', where: { status: 'PROCESSING' } },
  enviados: { label: 'Enviados e entregues', where: { status: { in: ['SHIPPED', 'DELIVERED'] } } },
  cancelados: { label: 'Cancelados', where: { status: 'CANCELLED' } },
  alertas: { label: 'Com alerta', where: { events: { some: { type: { in: [...ALERT_EVENT_TYPES] } } } } },
  todos: { label: 'Todos', where: {} },
} as const satisfies Record<string, { label: string; where: Prisma.OrderWhereInput }>;

export type AdminOrderView = keyof typeof ADMIN_ORDER_VIEWS;
export const isAdminOrderView = (v: string | undefined): v is AdminOrderView => !!v && v in ADMIN_ORDER_VIEWS;

export interface AdminOrderQuery {
  view?: AdminOrderView;
  search?: string;
  page?: number;
}

function searchWhere(search: string | undefined): Prisma.OrderWhereInput {
  const q = search?.trim().slice(0, 100);
  if (!q) return {};
  return {
    OR: [
      { code: { contains: q, mode: 'insensitive' } },
      { customerName: { contains: q, mode: 'insensitive' } },
      { customerEmail: { contains: q, mode: 'insensitive' } },
    ],
  };
}

export async function listAdminOrders({ view = 'validar', search, page = 1 }: AdminOrderQuery) {
  const where: Prisma.OrderWhereInput = { AND: [ADMIN_ORDER_VIEWS[view].where, searchWhere(search)] };
  const total = await prisma.order.count({ where });
  const pages = Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE));
  const current = Math.min(Math.max(1, Math.trunc(page) || 1), pages);
  const items = await prisma.order.findMany({
    where,
    orderBy: { createdAt: view === 'validar' || view === 'envio-pendente' ? 'asc' : 'desc' },
    skip: (current - 1) * ADMIN_PAGE_SIZE,
    take: ADMIN_PAGE_SIZE,
    select: {
      code: true, createdAt: true, customerName: true, customerEmail: true, totalCents: true, paymentMethod: true,
      status: true, paymentStatus: true, erpStatus: true, shippingStatus: true, shippingService: true,
      _count: { select: { items: true, events: { where: { type: { in: [...ALERT_EVENT_TYPES] } } } } },
    },
  });
  return { items, total, page: current, pages };
}

/** Quantidade de pedidos em cada lista (para as abas e o resumo). */
export async function countAdminOrderViews(): Promise<Record<AdminOrderView, number>> {
  const entries = await Promise.all(
    (Object.keys(ADMIN_ORDER_VIEWS) as AdminOrderView[]).map(async (view) => [view, await prisma.order.count({ where: ADMIN_ORDER_VIEWS[view].where })] as const),
  );
  return Object.fromEntries(entries) as Record<AdminOrderView, number>;
}

export const getAdminOrder = (code: string) =>
  prisma.order.findUnique({
    where: { code },
    include: {
      items: { orderBy: { id: 'asc' } },
      payments: { orderBy: { createdAt: 'desc' } },
      events: { orderBy: { createdAt: 'asc' } },
      notifications: { orderBy: { createdAt: 'asc' }, select: { id: true, channel: true, event: true, status: true, lastError: true, sentAt: true, createdAt: true } },
      erpLogs: { orderBy: { createdAt: 'desc' }, take: 10, select: { id: true, operation: true, outcome: true, message: true, createdAt: true } },
    },
  });

export type AdminOrder = NonNullable<Awaited<ReturnType<typeof getAdminOrder>>>;

export interface AdminActor { id: string; name: string }

/** O que o painel pode oferecer para um pedido (as mesmas regras são conferidas de novo na ação). */
export function adminOrderActions(order: Pick<AdminOrder, 'status' | 'paymentStatus' | 'erpStatus'>) {
  return {
    canValidate: order.status === 'CONFIRMED' && order.paymentStatus === 'APPROVED',
    canResend: order.status === 'PROCESSING' && order.paymentStatus === 'APPROVED' && order.erpStatus !== 'SENT',
    canCancel: order.status === 'AWAITING_PAYMENT' || order.status === 'CONFIRMED' || order.status === 'PROCESSING',
  };
}

/**
 * Valida a venda: CONFIRMED → PROCESSING (registrando quem validou) e envia ao sistema da loja.
 * A mudança de status é atômica: dois cliques ou duas abas não validam duas vezes.
 */
export async function validateOrder(code: string, actor: AdminActor): Promise<ErpOutcome> {
  const order = await prisma.order.findUnique({ where: { code }, select: { id: true, status: true, paymentStatus: true } });
  if (!order) throw new AppError('ORDER_NOT_FOUND', 'Pedido não encontrado.', 404);
  if (order.paymentStatus !== 'APPROVED') throw new AppError('PAYMENT_NOT_APPROVED', 'Só é possível validar um pedido com pagamento aprovado.', 409);
  if (order.status !== 'CONFIRMED') throw new AppError('ORDER_NOT_VALIDATABLE', 'Este pedido não está aguardando validação.', 409);

  const claimed = await prisma.$transaction(async (tx) => {
    const updated = await tx.order.updateMany({ where: { id: order.id, status: 'CONFIRMED', paymentStatus: 'APPROVED' }, data: { status: 'PROCESSING' } });
    if (updated.count === 0) return false;
    await tx.orderEvent.create({
      data: {
        orderId: order.id, source: 'SITE', type: 'ORDER_VALIDATED', fromStatus: 'CONFIRMED', toStatus: 'PROCESSING',
        description: `Venda validada no painel por ${actor.name} (${actor.id}).`,
      },
    });
    return true;
  });
  if (!claimed) throw new AppError('ORDER_NOT_VALIDATABLE', 'Este pedido já foi validado ou mudou de situação. Atualize a página.', 409);
  return submitOrderToErp(order.id);
}

/** Tenta de novo o envio ao sistema da loja de um pedido já validado. */
export async function resendOrderToErp(code: string): Promise<ErpOutcome> {
  const order = await prisma.order.findUnique({ where: { code }, select: { id: true, status: true, paymentStatus: true, erpStatus: true } });
  if (!order) throw new AppError('ORDER_NOT_FOUND', 'Pedido não encontrado.', 404);
  if (!adminOrderActions(order).canResend) throw new AppError('ORDER_NOT_RESENDABLE', 'Este pedido não tem envio pendente ao sistema da loja.', 409);
  return submitOrderToErp(order.id);
}

/** Cancela pelo painel. O reembolso de um pagamento aprovado NÃO é automático. */
export async function cancelOrderByAdmin(code: string, reason: string, actor: AdminActor) {
  const order = await prisma.order.findUnique({ where: { code }, select: { id: true, status: true, paymentStatus: true, erpStatus: true } });
  if (!order) throw new AppError('ORDER_NOT_FOUND', 'Pedido não encontrado.', 404);
  if (!adminOrderActions(order).canCancel) throw new AppError('CANCELLATION_NOT_ALLOWED', 'Este pedido não pode mais ser cancelado.', 409);
  // Pedido ainda não pago: encerra a cobrança aberta antes, para o cliente não pagar um pedido cancelado.
  if (order.status === 'AWAITING_PAYMENT') {
    const attempts = await closeOpenPaymentAttempts(order.id);
    if (attempts === 'paid') throw new AppError('ORDER_JUST_PAID', 'O pagamento deste pedido acabou de ser aprovado. Atualize a página e confira antes de cancelar.', 409);
    if (attempts === 'busy') throw new AppError('PAYMENT_IN_PROGRESS', 'Há um pagamento em andamento ou em análise neste pedido. Tente cancelar de novo em alguns minutos.', 409);
  }
  const outcome = await cancelOrder(order.id, reason);
  // Quem cancelou fica num evento interno (o cliente vê só o motivo).
  await prisma.orderEvent.create({ data: { orderId: order.id, source: 'SITE', type: 'ADMIN_ORDER_CANCELLED', description: `Cancelado no painel por ${actor.name} (${actor.id}).` } });
  return { outcome, refundNeeded: order.paymentStatus === 'APPROVED' };
}
