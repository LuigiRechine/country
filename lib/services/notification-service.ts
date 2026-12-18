// Fila de avisos do pedido (ADR-012): grava junto com a mudança do pedido, envia depois.
import { STORE } from '@/config/store';
import { prisma } from '@/lib/db/client';
import { env } from '@/lib/env';
import { getEmailSender, getWhatsAppSender } from '@/lib/notifications';
import type { SendResult } from '@/lib/notifications/channels';
import { orderEmail, orderWhatsApp, type NoticeOrder, type OrderNoticeEvent } from '@/lib/notifications/templates';
import type { Notification, Prisma } from '@/generated/prisma/client';
import type { NotificationChannel, OrderStatus } from '@/generated/prisma/enums';

const MAX_ATTEMPTS = 5;
/** Espera antes de cada nova tentativa. */
const BACKOFF_MS = [60_000, 5 * 60_000, 30 * 60_000, 2 * 60 * 60_000];
/** Tempo reservado para um envio em andamento: ninguém mais pega o mesmo aviso. */
const CLAIM_MS = 2 * 60_000;
/** Depois disso o aviso perdeu o sentido (e a chave de idempotência do e-mail já venceu). */
const MAX_AGE_MS = 24 * 60 * 60_000;

/** Situações em que o aviso ainda faz sentido na hora do envio. */
const STILL_VALID: Partial<Record<OrderNoticeEvent, readonly OrderStatus[]>> = {
  ORDER_RECEIVED: ['AWAITING_PAYMENT'],
  PAYMENT_APPROVED: ['CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED'],
  STORE_ORDER_PAID: ['CONFIRMED', 'PROCESSING'],
};

/** Coloca os avisos na fila. Chame DENTRO da transação que muda o pedido. Nunca duplica. */
export async function enqueueOrderNotice(tx: Prisma.TransactionClient, orderId: string, event: Exclude<OrderNoticeEvent, 'STORE_ORDER_PAID'>) {
  const order = await tx.order.findUniqueOrThrow({
    where: { id: orderId },
    select: { code: true, customerEmail: true, customerPhone: true, user: { select: { whatsappOptIn: true } } },
  });
  const rows: { channel: NotificationChannel; event: OrderNoticeEvent; recipient: string; configured: boolean }[] = [
    { channel: 'EMAIL', event, recipient: order.customerEmail, configured: getEmailSender().configured },
  ];
  // WhatsApp só com telefone e autorização do cliente.
  if (order.customerPhone && order.user.whatsappOptIn) {
    rows.push({ channel: 'WHATSAPP', event, recipient: order.customerPhone, configured: getWhatsAppSender().configured });
  }
  const storeEmail = env().STORE_NOTIFICATION_EMAIL;
  if (event === 'PAYMENT_APPROVED' && storeEmail) {
    rows.push({ channel: 'EMAIL', event: 'STORE_ORDER_PAID', recipient: storeEmail, configured: getEmailSender().configured });
  }
  await tx.notification.createMany({
    data: rows.map(({ configured, ...row }) => ({
      ...row, orderId, dedupeKey: `${order.code}:${row.event}:${row.channel}`,
      // Canal desligado: fica registrado que não foi enviado (não sai atrasado quando for ligado).
      ...(configured ? {} : { status: 'SKIPPED' as const, lastError: 'NOT_CONFIGURED' }),
    })),
    skipDuplicates: true,
  });
}

async function send(notice: Notification, order: NoticeOrder): Promise<SendResult> {
  const event = notice.event as OrderNoticeEvent;
  if (notice.channel === 'EMAIL') {
    return getEmailSender().send({
      to: notice.recipient, ...orderEmail(event, order), idempotencyKey: `notice/${notice.id}`,
      ...(event === 'STORE_ORDER_PAID' ? {} : { replyTo: STORE.email }),
    });
  }
  const message = orderWhatsApp(event, order);
  if (!message) return { ok: false, code: 'NO_TEMPLATE', retryable: false };
  return getWhatsAppSender().sendTemplate({ phone: notice.recipient, ...message });
}

export interface DispatchSummary { sent: number; failed: number; retrying: number; skipped: number }

/** Envia os avisos pendentes. Pode rodar ao mesmo tempo em vários processos: cada aviso é reservado antes. */
export async function dispatchNotifications({ limit = 20, orderId }: { limit?: number; orderId?: string } = {}): Promise<DispatchSummary> {
  const summary: DispatchSummary = { sent: 0, failed: 0, retrying: 0, skipped: 0 };
  const due = await prisma.notification.findMany({
    where: { status: 'PENDING', nextAttemptAt: { lte: new Date() }, ...(orderId ? { orderId } : {}) },
    orderBy: { nextAttemptAt: 'asc' }, take: limit,
  });
  for (const notice of due) {
    const claimed = await prisma.notification.updateMany({
      where: { id: notice.id, status: 'PENDING', attempts: notice.attempts, nextAttemptAt: notice.nextAttemptAt },
      data: { attempts: { increment: 1 }, nextAttemptAt: new Date(Date.now() + CLAIM_MS) },
    });
    if (claimed.count === 0) continue;

    const finish = (data: Prisma.NotificationUpdateInput) => prisma.notification.update({ where: { id: notice.id }, data });
    const order = await prisma.order.findUniqueOrThrow({ where: { id: notice.orderId }, include: { items: { orderBy: { id: 'asc' } } } });
    const valid = STILL_VALID[notice.event as OrderNoticeEvent];
    const stale = Date.now() - notice.createdAt.getTime() > MAX_AGE_MS;
    if (stale || (valid && !valid.includes(order.status))) {
      await finish({ status: 'SKIPPED', lastError: stale ? 'TOO_OLD' : 'SUPERSEDED' });
      summary.skipped++;
      continue;
    }

    let result: SendResult;
    try { result = await send(notice, order); } catch { result = { ok: false, code: 'INTERNAL', retryable: true }; }
    const attempts = notice.attempts + 1;
    if (result.ok) {
      await finish({ status: 'SENT', sentAt: new Date(), providerMessageId: result.messageId, lastError: null });
      summary.sent++;
    } else if (result.retryable && attempts < MAX_ATTEMPTS) {
      await finish({ lastError: result.code, nextAttemptAt: new Date(Date.now() + BACKOFF_MS[attempts - 1]) });
      summary.retrying++;
    } else {
      await finish({ status: 'FAILED', lastError: result.code });
      console.warn(`[avisos] ${notice.event}/${notice.channel} do pedido ${order.code} não enviado: ${result.code}`);
      summary.failed++;
    }
  }
  return summary;
}
