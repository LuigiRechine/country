import './env';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { hasTestDb } from './env';
import { prisma } from '@/lib/db/client';
import { resetEnvCache } from '@/lib/env';
import { setPaymentGatewayForTests } from '@/lib/payments';
import type { GatewayOrder, GatewayResult, PaymentGateway } from '@/lib/payments/gateway';
import { NotConfiguredPaymentGateway } from '@/lib/payments/not-configured';
import { setSendersForTests } from '@/lib/notifications';
import type { EmailMessage, SendResult, WhatsAppTemplateMessage } from '@/lib/notifications/channels';
import { dispatchNotifications } from '@/lib/services/notification-service';
import { expireOrder, expireOverdueOrders } from '@/lib/services/order-expiry-service';
import { startPixPayment } from '@/lib/services/online-payment-service';
import { cancelOrderByAdmin } from '@/lib/services/admin-order-service';
import { updateProfile } from '@/lib/services/account-service';
import { cancelOrder } from '@/lib/services/erp-sync-service';
import { authenticateUser } from '@/lib/services/auth-service';
import { createSession, findSessionUser } from '@/lib/auth/session-store';
import { isResetTokenValid, registerResetRequest, resetPassword, sendPasswordReset } from '@/lib/services/password-reset-service';
import { GET as cronGET } from '@/app/api/cron/manutencao/route';
import { GET as healthGET } from '@/app/api/health/route';
import { approvePayment, createTestAddress, createTestUser, placeOrder, resetEverythingAndSeed, resetTransactional, TEST_PASSWORD } from './helpers';

const CRON = 'segredo-da-rotina-para-testes-0123456789';
const ACTOR = { id: 'admin', name: 'Lojista' };

class PixGateway implements PaymentGateway {
  readonly info = { name: 'fake', mode: 'sandbox' as const };
  orders = new Map<string, GatewayOrder>();
  offline = false;
  cancels: string[] = [];
  /** O cliente paga exatamente quando o cancelamento é pedido. */
  payOnCancel = false;
  async createOrder(input: Parameters<PaymentGateway['createOrder']>[0]): Promise<GatewayResult<GatewayOrder>> {
    const id = `ORD${this.orders.size + 1}`;
    this.orders.set(id, {
      id, externalReference: input.externalReference, status: 'action_required', statusDetail: 'waiting_transfer', totalAmountCents: input.amountCents, totalPaidAmountCents: 0,
      payment: { id: `PAY${id}`, status: 'action_required', statusDetail: 'waiting_transfer', amountCents: input.amountCents, methodId: 'pix', methodType: 'bank_transfer', installments: null, pix: { qrCode: 'qr', qrCodeBase64: null, ticketUrl: null }, expiresAt: null },
    });
    return { ok: true, data: this.orders.get(id)! };
  }
  async getOrder(id: string): Promise<GatewayResult<GatewayOrder>> {
    if (this.offline) return { ok: false, code: 'UNAVAILABLE', message: 'x', retryable: true };
    const o = this.orders.get(id);
    return o ? { ok: true, data: o } : { ok: false, code: 'NOT_FOUND', message: 'x', retryable: false };
  }
  async cancelOrder(id: string): Promise<GatewayResult<GatewayOrder>> {
    this.cancels.push(id);
    if (this.payOnCancel) { this.set(id, 'processed', 'accredited'); return { ok: false, code: 'CONFLICT', message: 'x', retryable: false }; }
    this.set(id, 'canceled', 'canceled');
    return this.getOrder(id);
  }
  set(id: string, status: string, detail: string) { this.orders.set(id, { ...this.orders.get(id)!, status, statusDetail: detail }); }
}

describe.skipIf(!hasTestDb)('avisos, prazo de pagamento e senha', () => {
  let gw: PixGateway;
  let userId: string;
  let addressId: string;
  let emails: EmailMessage[];
  let whats: WhatsAppTemplateMessage[];
  let emailResult: SendResult;

  beforeAll(async () => {
    process.env.CRON_SECRET = CRON;
    process.env.STORE_NOTIFICATION_EMAIL = 'loja@example.com';
    resetEnvCache();
    await resetEverythingAndSeed();
  });
  beforeEach(async () => {
    await resetTransactional();
    gw = new PixGateway();
    setPaymentGatewayForTests(gw);
    emails = [];
    whats = [];
    emailResult = { ok: true, messageId: 'm1' };
    setSendersForTests({
      email: { configured: true, send: async (m) => { emails.push(m); return emailResult; } },
      whatsapp: { configured: true, sendTemplate: async (m) => { whats.push(m); return { ok: true, messageId: 'w1' }; } },
    });
    userId = (await createTestUser()).id;
    addressId = (await createTestAddress(userId)).id;
  });
  afterEach(() => { setPaymentGatewayForTests(null); setSendersForTests({}); });
  afterAll(async () => {
    delete process.env.CRON_SECRET;
    delete process.env.STORE_NOTIFICATION_EMAIL;
    resetEnvCache();
    await prisma.$disconnect();
  });

  // Subtotal acima de R$ 300 para SP: frete grátis definido, portanto com prazo de pagamento.
  const place = async () => (await placeOrder(userId, addressId)).order;
  const overdue = (id: string) => prisma.order.update({ where: { id }, data: { paymentDueAt: new Date(Date.now() - 1000) } });
  const reload = (id: string) => prisma.order.findUniqueOrThrow({ where: { id }, include: { payments: true, events: true, notifications: true, movements: true } });

  describe('avisos', () => {
    it('pedido e pagamento: um e-mail de cada, com aviso à loja, sem repetir', async () => {
      const order = await place();
      await dispatchNotifications();
      await approvePayment(order.code);
      await dispatchNotifications();
      await dispatchNotifications();
      expect(emails.map((m) => `${m.to} ${m.subject.split(':')[0]}`).sort()).toEqual([
        'cliente@example.com Pagamento aprovado', `cliente@example.com Recebemos o seu pedido ${order.code}`, 'loja@example.com Venda paga',
      ]);
      expect(whats).toEqual([]); // sem autorização do cliente
    });
    it('WhatsApp só com autorização; retirar o telefone retira a autorização', async () => {
      await updateProfile(userId, { phone: '15988887777', whatsappOptIn: true });
      await place();
      await dispatchNotifications();
      expect(whats).toMatchObject([{ phone: '15988887777', template: 'pedido_recebido' }]);
      const user = await updateProfile(userId, { phone: null });
      expect(await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).toMatchObject({ whatsappOptIn: false, whatsappOptInAt: null });
    });
    it('canal desligado: registra que não enviou e o pedido segue normal', async () => {
      setSendersForTests({});
      const order = await place();
      expect((await reload(order.id)).notifications).toMatchObject([{ status: 'SKIPPED', lastError: 'NOT_CONFIGURED' }]);
    });
    it('falha temporária tenta de novo mais tarde, com a mesma chave; definitiva encerra', async () => {
      const order = await place();
      emailResult = { ok: false, code: 'HTTP_503', retryable: true };
      expect(await dispatchNotifications()).toMatchObject({ retrying: 1 });
      expect(await dispatchNotifications()).toMatchObject({ retrying: 0, sent: 0 }); // ainda não é a hora
      await prisma.notification.updateMany({ data: { nextAttemptAt: new Date() } });
      emailResult = { ok: false, code: 'HTTP_422', retryable: false };
      expect(await dispatchNotifications()).toMatchObject({ failed: 1 });
      expect(emails[0].idempotencyKey).toBe(emails[1].idempotencyKey);
      expect((await reload(order.id)).status).toBe('AWAITING_PAYMENT');
    });
    it('envios simultâneos não duplicam', async () => {
      await place();
      await Promise.all([dispatchNotifications(), dispatchNotifications(), dispatchNotifications()]);
      expect(emails).toHaveLength(1);
    });
    it('aviso que perdeu o sentido não é enviado', async () => {
      const order = await place();
      await cancelOrder(order.code, 'cliente desistiu');
      await dispatchNotifications();
      expect(emails.map((m) => m.subject)).toEqual([`Pedido ${order.code} cancelado`]);
    });
  });

  describe('prazo de pagamento', () => {
    it('pedido pago pelo site tem 48 horas; sem pagamento online não tem prazo', async () => {
      const order = await place();
      expect(Math.round((order.paymentDueAt!.getTime() - Date.now()) / 3_600_000)).toBe(48);
      setPaymentGatewayForTests(new NotConfiguredPaymentGateway());
      const manual = await place();
      expect(manual.paymentDueAt).toBeNull();
      expect(await expireOrder(manual.id)).toBe('skipped');
    });
    it('vencido: encerra o Pix no gateway, cancela, avisa e não cobra mais', async () => {
      const order = await place();
      await startPixPayment(userId, order.code);
      await overdue(order.id);
      await expect(startPixPayment(userId, order.code)).rejects.toMatchObject({ code: 'PAYMENT_DEADLINE_PASSED' });
      expect(await expireOverdueOrders()).toMatchObject({ expired: 1 });
      expect(gw.cancels).toEqual(['ORD1']);
      const after = await reload(order.id);
      expect(after).toMatchObject({ status: 'CANCELLED', paymentStatus: 'CANCELLED' });
      expect(after.events.filter((e) => e.type === 'ORDER_EXPIRED')).toHaveLength(1);
      expect(after.movements.filter((m) => m.kind === 'SITE_ORDER_CANCELLED')).toHaveLength(1);
      await dispatchNotifications();
      expect(emails.map((m) => m.subject)).toEqual([`Pedido ${order.code} cancelado por falta de pagamento`]);
      expect(await expireOverdueOrders()).toMatchObject({ expired: 0 });
    });
    it('dentro do prazo não mexe', async () => {
      const order = await place();
      expect(await expireOverdueOrders()).toEqual({ expired: 0, paid: 0, waiting: 0, skipped: 0 });
      expect((await reload(order.id)).status).toBe('AWAITING_PAYMENT');
    });
    it('pagamento feito que o site ainda não sabia: confirma em vez de cancelar', async () => {
      const order = await place();
      await startPixPayment(userId, order.code);
      gw.set('ORD1', 'processed', 'accredited');
      await overdue(order.id);
      expect(await expireOrder(order.id)).toBe('paid');
      expect(await reload(order.id)).toMatchObject({ status: 'CONFIRMED', paymentStatus: 'APPROVED' });
    });
    it('pago no instante do cancelamento: vale o pagamento', async () => {
      const order = await place();
      await startPixPayment(userId, order.code);
      await overdue(order.id);
      gw.payOnCancel = true;
      expect(await expireOrder(order.id)).toBe('paid');
      expect((await reload(order.id)).status).toBe('CONFIRMED');
    });
    it('gateway fora do ar ou pagamento em análise: espera', async () => {
      const order = await place();
      await startPixPayment(userId, order.code);
      await overdue(order.id);
      gw.offline = true;
      expect(await expireOrder(order.id)).toBe('waiting');
      gw.offline = false;
      gw.set('ORD1', 'processing', 'in_review');
      expect(await expireOrder(order.id)).toBe('waiting');
      expect((await reload(order.id)).status).toBe('AWAITING_PAYMENT');
    });
    it('aprovação e vencimento ao mesmo tempo: nunca cancela em silêncio um pedido pago', async () => {
      for (let i = 0; i < 8; i++) {
        const order = await place();
        await overdue(order.id);
        await Promise.all([expireOrder(order.id), approvePayment(order.code)]);
        const after = await reload(order.id);
        expect(after.paymentStatus).toBe('APPROVED');
        if (after.status === 'CANCELLED') expect(after.events.some((e) => e.type === 'PAYMENT_ON_CANCELLED_ORDER')).toBe(true);
        else expect(after.status).toBe('CONFIRMED');
      }
    });
    it('cancelar no painel encerra o Pix; se acabou de ser pago, recusa o cancelamento', async () => {
      const first = await place();
      await startPixPayment(userId, first.code);
      await cancelOrderByAdmin(first.code, 'sem estoque', ACTOR);
      expect(gw.cancels).toEqual(['ORD1']);
      const second = await place();
      await startPixPayment(userId, second.code);
      gw.set('ORD2', 'processed', 'accredited');
      await expect(cancelOrderByAdmin(second.code, 'sem estoque', ACTOR)).rejects.toMatchObject({ code: 'ORDER_JUST_PAID' });
      expect((await reload(second.id)).status).toBe('CONFIRMED');
    });
  });

  describe('rotina automática', () => {
    const call = (auth?: string) => cronGET(new Request('http://x/api/cron/manutencao', { headers: auth ? { authorization: auth } : {} }));
    it('exige o segredo', async () => {
      expect((await call()).status).toBe(401);
      expect((await call('Bearer errado')).status).toBe(401);
    });
    it('expira e envia numa só chamada', async () => {
      const order = await place();
      await overdue(order.id);
      const response = await call(`Bearer ${CRON}`);
      expect(response.status).toBe(200);
      expect((await response.json()).data).toMatchObject({ orders: { expired: 1 }, notifications: { sent: 1 } });
    });
    it('verificação de saúde', async () => { expect((await healthGET()).status).toBe(200); });
  });

  describe('redefinição de senha', () => {
    const tokenFrom = (m: EmailMessage) => m.text.match(/token=([\w-]+)/)![1];
    it('troca a senha, encerra as sessões e o link só vale uma vez', async () => {
      const { token: session } = await createSession(userId);
      expect(await sendPasswordReset('cliente@example.com')).toBe(true);
      const token = tokenFrom(emails[0]);
      expect(JSON.stringify(await prisma.passwordResetToken.findMany())).not.toContain(token); // só o hash
      await resetPassword(token, 'nova-senha-segura-1');
      expect(await findSessionUser(session)).toBeNull();
      await expect(authenticateUser({ email: 'cliente@example.com', password: TEST_PASSWORD }, 'ip')).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
      expect((await authenticateUser({ email: 'cliente@example.com', password: 'nova-senha-segura-1' }, 'ip')).id).toBe(userId);
      await expect(resetPassword(token, 'outra-senha-segura')).rejects.toMatchObject({ code: 'RESET_LINK_INVALID' });
    });
    it('link vencido, inventado ou vazio não vale', async () => {
      await sendPasswordReset('cliente@example.com');
      await prisma.passwordResetToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1) } });
      for (const t of [tokenFrom(emails[0]), 'x'.repeat(43), '', undefined]) expect(await isResetTokenValid(t)).toBe(false);
    });
    it('e-mail sem conta não envia nada, e o limite vale igual para todos', async () => {
      expect(await sendPasswordReset('ninguem@example.com')).toBe(false);
      expect(emails).toHaveLength(0);
      for (let i = 0; i < 3; i++) await registerResetRequest('ninguem@example.com', `ip-${i}`);
      await expect(registerResetRequest('ninguem@example.com', 'ip-9')).rejects.toMatchObject({ status: 429 });
    });
  });
});
