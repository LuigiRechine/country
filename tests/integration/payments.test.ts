import './env';
import { createHmac } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { hasTestDb } from './env';
import { prisma } from '@/lib/db/client';
import { resetEnvCache } from '@/lib/env';
import { setPaymentGatewayForTests } from '@/lib/payments';
import type { CreateGatewayOrderInput, GatewayOrder, GatewayResult, PaymentGateway } from '@/lib/payments/gateway';
import { NotConfiguredPaymentGateway } from '@/lib/payments/not-configured';
import {
  applyGatewayOrder, buildPaymentPanel, handleMercadoPagoNotification, payWithCard, refreshPaymentForUser, startPixPayment,
} from '@/lib/services/online-payment-service';
import { POST as webhookPOST } from '@/app/api/webhooks/mercadopago/route';
import { createTestAddress, createTestUser, placeOrder, resetEverythingAndSeed, resetTransactional } from './helpers';

const SECRET = 'segredo-webhook-de-teste-0123456789';

/** Gateway falso em memória: imita a API de Orders sem rede. */
class FakeGateway implements PaymentGateway {
  readonly info = { name: 'fake', mode: 'sandbox' as const };
  orders = new Map<string, GatewayOrder>();
  byKey = new Map<string, string>();
  created: CreateGatewayOrderInput[] = [];
  nextCreate: 'ok' | 'unavailable' | 'rejected' | 'unavailable_but_created' = 'ok';
  getFails = false;
  cardOutcome: { status: string; detail: string } = { status: 'processed', detail: 'accredited' };
  private seq = 0;

  async createOrder(input: CreateGatewayOrderInput): Promise<GatewayResult<GatewayOrder>> {
    this.created.push(input);
    if (this.nextCreate === 'unavailable') return { ok: false, code: 'UNAVAILABLE', message: 'x', retryable: true };
    if (this.nextCreate === 'rejected') return { ok: false, code: 'INVALID_REQUEST', message: 'x', retryable: false, httpStatus: 400 };
    const existing = this.byKey.get(input.idempotencyKey);
    if (existing) return { ok: true, data: this.orders.get(existing)! };
    const id = `ORDTEST${++this.seq}`;
    const pix = input.method === 'PIX';
    const order: GatewayOrder = {
      id, externalReference: input.externalReference,
      status: pix ? 'action_required' : this.cardOutcome.status, statusDetail: pix ? 'waiting_transfer' : this.cardOutcome.detail,
      totalAmountCents: input.amountCents, totalPaidAmountCents: 0,
      payment: {
        id: `PAY${this.seq}`, status: pix ? 'action_required' : this.cardOutcome.status, statusDetail: pix ? 'waiting_transfer' : this.cardOutcome.detail,
        amountCents: input.amountCents, methodId: pix ? 'pix' : input.card!.paymentMethodId, methodType: pix ? 'bank_transfer' : 'credit_card',
        installments: pix ? null : input.card!.installments,
        pix: pix ? { qrCode: `000201-pix-${id}`, qrCodeBase64: 'iVBORw0KGgo=', ticketUrl: null } : null,
        expiresAt: pix ? new Date(Date.now() + 24 * 3600_000).toISOString() : null,
      },
    };
    this.orders.set(id, order);
    this.byKey.set(input.idempotencyKey, id);
    if (this.nextCreate === 'unavailable_but_created') return { ok: false, code: 'UNAVAILABLE', message: 'x', retryable: true };
    return { ok: true, data: order };
  }
  async getOrder(id: string): Promise<GatewayResult<GatewayOrder>> {
    if (this.getFails) return { ok: false, code: 'UNAVAILABLE', message: 'x', retryable: true };
    const o = this.orders.get(id);
    return o ? { ok: true, data: o } : { ok: false, code: 'NOT_FOUND', message: 'x', retryable: false };
  }
  async cancelOrder(id: string) { return this.getOrder(id); }

  /** Simula uma mudança de estado no gateway. */
  set(id: string, status: string, detail: string, patch: Partial<GatewayOrder> = {}) {
    const o = this.orders.get(id)!;
    this.orders.set(id, { ...o, status, statusDetail: detail, ...patch, payment: o.payment && { ...o.payment, status, statusDetail: detail } });
  }
}

const CARD = { token: 'tok_teste_abcdefghijkl', paymentMethodId: 'master', paymentTypeId: 'credit_card' as const, installments: 10, payer: { email: 'cliente@example.com', identification: { type: 'CPF', number: '12345678909' } } };

function signedNotification(dataId: string, body: object = { type: 'order', action: 'order.updated', live_mode: false, data: { id: dataId } }, secret = SECRET) {
  const ts = String(Math.floor(Date.now() / 1000));
  const requestId = `req-${Math.random().toString(36).slice(2)}`;
  const v1 = createHmac('sha256', secret).update(`id:${dataId.toLowerCase()};request-id:${requestId};ts:${ts};`).digest('hex');
  return { rawBody: JSON.stringify(body), signatureHeader: `ts=${ts},v1=${v1}`, requestId, queryDataId: dataId.toLowerCase() };
}

describe.skipIf(!hasTestDb)('pagamento online (gateway falso)', () => {
  let gw: FakeGateway;
  let userId: string;
  let addressId: string;

  beforeAll(resetEverythingAndSeed);
  beforeEach(async () => {
    await resetTransactional();
    gw = new FakeGateway();
    setPaymentGatewayForTests(gw);
    process.env.MERCADOPAGO_WEBHOOK_SECRET = SECRET;
    process.env.MERCADOPAGO_MODE = 'sandbox';
    resetEnvCache();
    userId = (await createTestUser()).id;
    addressId = (await createTestAddress(userId, { isDefault: true })).id;
  });
  afterEach(() => setPaymentGatewayForTests(null));
  afterAll(async () => { delete process.env.MERCADOPAGO_WEBHOOK_SECRET; resetEnvCache(); await prisma.$disconnect(); });

  /** Produto 1 custa R$ 549,90: frete grátis, total definitivo. */
  const placeFree = (method: 'PIX' | 'CREDIT_CARD' = 'PIX') => placeOrder(userId, addressId, { productId: 1, method });

  describe('Pix', () => {
    it('cobra exatamente o total do servidor (com desconto PIX) e gera um único QR Code', async () => {
      const { order } = await placeFree('PIX');
      expect(order.discountCents).toBeGreaterThan(0);
      const panel = await startPixPayment(userId, order.code);
      expect(gw.created).toHaveLength(1);
      expect(gw.created[0]).toMatchObject({ amountCents: order.totalCents, externalReference: order.code, method: 'PIX' });
      expect(panel.attempt).toMatchObject({ status: 'PENDING', pix: { qrCode: expect.stringContaining('000201') } });

      // Repetir (ou duas abas) reaproveita o mesmo Pix.
      await startPixPayment(userId, order.code);
      expect(gw.created).toHaveLength(1);
      const payments = await prisma.payment.findMany({ where: { orderId: order.id, provider: 'MERCADO_PAGO' } });
      expect(payments).toHaveLength(1);
      expect(payments[0]).toMatchObject({ amountCents: order.totalCents, method: 'PIX', status: 'PENDING' });
    });

    it('aprovação pela notificação confirma o pedido e não toca no estoque', async () => {
      const { order } = await placeFree('PIX');
      await startPixPayment(userId, order.code);
      const id = [...gw.orders.keys()][0];
      const stockBefore = await prisma.stockMovement.count();
      gw.set(id, 'processed', 'accredited', { totalPaidAmountCents: order.totalCents });

      expect(await handleMercadoPagoNotification(signedNotification(id))).toEqual({ httpStatus: 200, result: 'applied' });
      const paid = await prisma.order.findUniqueOrThrow({ where: { id: order.id }, include: { payments: true } });
      expect(paid).toMatchObject({ status: 'CONFIRMED', paymentStatus: 'APPROVED' });
      expect(paid.payments.find((p) => p.provider === 'MERCADO_PAGO')).toMatchObject({ status: 'APPROVED', gatewayTransactionId: id });
      expect(await prisma.stockMovement.count()).toBe(stockBefore);

      // Notificação repetida: nada muda, nenhum evento a mais.
      const events = await prisma.orderEvent.count({ where: { orderId: order.id } });
      expect(await handleMercadoPagoNotification(signedNotification(id))).toMatchObject({ httpStatus: 200 });
      expect(await prisma.orderEvent.count({ where: { orderId: order.id } })).toBe(events);
      // Depois de pago, não há como pagar de novo.
      await expect(startPixPayment(userId, order.code)).rejects.toMatchObject({ code: 'PAYMENT_ALREADY_PAID' });
    });

    it('Pix expirado vira CANCELADO e permite gerar outro', async () => {
      const { order } = await placeFree('PIX');
      await startPixPayment(userId, order.code);
      const first = [...gw.orders.keys()][0];
      gw.set(first, 'canceled', 'expired');
      await handleMercadoPagoNotification(signedNotification(first));
      expect(await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).toMatchObject({ status: 'AWAITING_PAYMENT', paymentStatus: 'CANCELLED' });

      await startPixPayment(userId, order.code);
      expect(gw.created).toHaveLength(2);
      expect(gw.created[0].idempotencyKey).not.toBe(gw.created[1].idempotencyKey);
    });
  });

  describe('cartão', () => {
    it('aprovado confirma; parcelas e valor conferidos', async () => {
      const { order } = await placeFree('CREDIT_CARD');
      const panel = await payWithCard(userId, order.code, CARD);
      expect(gw.created[0]).toMatchObject({ amountCents: order.totalCents, method: 'CREDIT_CARD', card: { installments: 10 } });
      expect(panel.paymentStatus).toBe('APPROVED');
      // O pedido passa a mostrar as parcelas efetivamente aprovadas.
      expect(await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).toMatchObject({ status: 'CONFIRMED', installments: 10 });
      // Nenhum dado de cartão ou CPF gravado.
      const stored = JSON.stringify(await prisma.payment.findMany()) + JSON.stringify(await prisma.paymentWebhookEvent.findMany());
      expect(stored).not.toContain('12345678909');
      expect(stored).not.toContain(CARD.token);
    });

    it('recusado mantém o pedido aguardando e permite nova tentativa', async () => {
      gw.cardOutcome = { status: 'failed', detail: 'rejected_by_issuer' };
      const { order } = await placeFree('CREDIT_CARD');
      const panel = await payWithCard(userId, order.code, CARD);
      expect(panel).toMatchObject({ paymentStatus: 'REJECTED', attempt: { status: 'REJECTED', failureReason: 'rejected_by_issuer' } });
      expect(await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).toMatchObject({ status: 'AWAITING_PAYMENT' });

      gw.cardOutcome = { status: 'processed', detail: 'accredited' };
      expect((await payWithCard(userId, order.code, CARD)).paymentStatus).toBe('APPROVED');
    });

    it('pendente (em análise) e depois aprovado pela consulta', async () => {
      gw.cardOutcome = { status: 'processing', detail: 'in_process' };
      const { order } = await placeFree('CREDIT_CARD');
      expect((await payWithCard(userId, order.code, CARD)).paymentStatus).toBe('IN_PROCESS');
      const id = [...gw.orders.keys()][0];
      gw.set(id, 'processed', 'accredited');
      await prisma.payment.updateMany({ where: { gatewayTransactionId: id }, data: { updatedAt: new Date(Date.now() - 60_000) } });
      expect((await refreshPaymentForUser(userId, order.code)).paymentStatus).toBe('APPROVED');
    });

    it('forma de pagamento diferente da do pedido é recusada (desconto PIX)', async () => {
      const { order } = await placeFree('PIX');
      await expect(payWithCard(userId, order.code, CARD)).rejects.toMatchObject({ code: 'PAYMENT_METHOD_MISMATCH' });
      const card = await placeFree('CREDIT_CARD');
      await expect(startPixPayment(userId, card.order.code)).rejects.toMatchObject({ code: 'PAYMENT_METHOD_MISMATCH' });
      expect(gw.created).toHaveLength(0);
    });
  });

  describe('falhas e consistência', () => {
    it('falha de comunicação: tentativa fica aberta e a notificação posterior a associa', async () => {
      gw.nextCreate = 'unavailable_but_created';
      const { order } = await placeFree('CREDIT_CARD');
      await expect(payWithCard(userId, order.code, CARD)).rejects.toMatchObject({ code: 'PAYMENT_GATEWAY_UNAVAILABLE' });
      // Nova tentativa imediata é bloqueada (evita cobrança dupla).
      gw.nextCreate = 'ok';
      await expect(payWithCard(userId, order.code, CARD)).rejects.toMatchObject({ code: 'PAYMENT_IN_PROGRESS' });
      expect(gw.created).toHaveLength(1);

      const id = [...gw.orders.keys()][0];
      expect(await handleMercadoPagoNotification(signedNotification(id))).toMatchObject({ httpStatus: 200, result: 'applied' });
      expect(await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).toMatchObject({ status: 'CONFIRMED', paymentStatus: 'APPROVED' });
    });

    it('recusa definitiva dos dados encerra a tentativa', async () => {
      gw.nextCreate = 'rejected';
      const { order } = await placeFree('CREDIT_CARD');
      await expect(payWithCard(userId, order.code, CARD)).rejects.toMatchObject({ code: 'PAYMENT_GATEWAY_REJECTED' });
      expect(await prisma.payment.findFirstOrThrow({ where: { orderId: order.id, provider: 'MERCADO_PAGO' } })).toMatchObject({ status: 'CANCELLED' });
    });

    it('valor divergente nunca confirma o pedido', async () => {
      const { order } = await placeFree('PIX');
      await startPixPayment(userId, order.code);
      const id = [...gw.orders.keys()][0];
      gw.set(id, 'processed', 'accredited', { totalAmountCents: 100 });
      await handleMercadoPagoNotification(signedNotification(id));
      const after = await prisma.order.findUniqueOrThrow({ where: { id: order.id }, include: { events: true } });
      expect(after.status).toBe('AWAITING_PAYMENT');
      expect(after.paymentStatus).toBe('IN_PROCESS');
      expect(after.events.some((e) => e.type === 'PAYMENT_DIVERGENCE')).toBe(true);
    });

    it('notificação fora de ordem não desfaz uma aprovação', async () => {
      const { order } = await placeFree('PIX');
      await startPixPayment(userId, order.code);
      const id = [...gw.orders.keys()][0];
      gw.set(id, 'processed', 'accredited');
      await applyGatewayOrder(gw.orders.get(id)!, 'test');
      gw.set(id, 'action_required', 'waiting_transfer');
      await applyGatewayOrder(gw.orders.get(id)!, 'test');
      expect(await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).toMatchObject({ status: 'CONFIRMED', paymentStatus: 'APPROVED' });
    });

    it('pagamento aprovado em pedido cancelado não reabre o pedido', async () => {
      const { order } = await placeFree('PIX');
      await startPixPayment(userId, order.code);
      await prisma.order.update({ where: { id: order.id }, data: { status: 'CANCELLED' } });
      const id = [...gw.orders.keys()][0];
      gw.set(id, 'processed', 'accredited');
      await applyGatewayOrder(gw.orders.get(id)!, 'test');
      const after = await prisma.order.findUniqueOrThrow({ where: { id: order.id }, include: { events: true } });
      expect(after.status).toBe('CANCELLED');
      expect(after.events.some((e) => e.type === 'PAYMENT_ON_CANCELLED_ORDER')).toBe(true);
    });

    it('frete a calcular e gateway sem credencial: sem pagamento online', async () => {
      const pending = await placeOrder(userId, addressId, { productId: 4, method: 'PIX' }); // R$ 179,90 < R$ 300
      expect(pending.order.shippingStatus).toBe('PENDING_QUOTE');
      await expect(startPixPayment(userId, pending.order.code)).rejects.toMatchObject({ code: 'PAYMENT_SHIPPING_PENDING' });

      setPaymentGatewayForTests(new NotConfiguredPaymentGateway());
      const free = await placeFree('PIX');
      const order = await prisma.order.findUniqueOrThrow({ where: { id: free.order.id }, include: { payments: true } });
      expect(buildPaymentPanel(order)).toMatchObject({ eligible: false, reason: 'NOT_CONFIGURED' });
      await expect(startPixPayment(userId, free.order.code)).rejects.toMatchObject({ code: 'PAYMENT_NOT_CONFIGURED' });
    });
  });

  describe('autorização', () => {
    it('cliente não paga nem consulta pedido de outro cliente', async () => {
      const { order } = await placeFree('PIX');
      const other = await createTestUser('outra@example.com', 'Outra Pessoa');
      await expect(startPixPayment(other.id, order.code)).rejects.toMatchObject({ code: 'ORDER_NOT_FOUND', status: 404 });
      await expect(payWithCard(other.id, order.code, CARD)).rejects.toMatchObject({ code: 'ORDER_NOT_FOUND' });
      await expect(refreshPaymentForUser(other.id, order.code)).rejects.toMatchObject({ code: 'ORDER_NOT_FOUND' });
      expect(gw.created).toHaveLength(0);
    });
  });

  describe('webhook', () => {
    it('recusa assinatura inválida ou ausente sem consultar o gateway', async () => {
      const { order } = await placeFree('PIX');
      await startPixPayment(userId, order.code);
      const id = [...gw.orders.keys()][0];
      gw.set(id, 'processed', 'accredited');
      expect(await handleMercadoPagoNotification(signedNotification(id, undefined, 'segredo-errado-0123456789'))).toMatchObject({ httpStatus: 401 });
      expect(await handleMercadoPagoNotification({ ...signedNotification(id), signatureHeader: null })).toMatchObject({ httpStatus: 401 });
      expect(await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).toMatchObject({ status: 'AWAITING_PAYMENT' });
    });

    it('o corpo da notificação não decide nada: o estado vem da consulta', async () => {
      const { order } = await placeFree('PIX');
      await startPixPayment(userId, order.code);
      const id = [...gw.orders.keys()][0];
      // Corpo afirma "processed", mas no gateway o Pix continua aguardando.
      const n = signedNotification(id, { type: 'order', action: 'order.processed', data: { id, status: 'processed' } });
      expect(await handleMercadoPagoNotification(n)).toMatchObject({ httpStatus: 200 });
      expect(await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).toMatchObject({ status: 'AWAITING_PAYMENT', paymentStatus: 'PENDING' });
    });

    it('ignora tipos e pedidos desconhecidos, e produção em sandbox', async () => {
      expect(await handleMercadoPagoNotification(signedNotification('123', { type: 'payment', data: { id: '123' } }))).toEqual({ httpStatus: 200, result: 'ignored_type' });
      expect(await handleMercadoPagoNotification(signedNotification('ORDNAOEXISTE'))).toEqual({ httpStatus: 200, result: 'ignored_not_found' });
      expect(await handleMercadoPagoNotification(signedNotification('ORDX', { type: 'order', live_mode: true, data: { id: 'ORDX' } }))).toEqual({ httpStatus: 200, result: 'ignored_live_mode' });
    });

    it('gateway fora do ar: 502 para o gateway reenviar', async () => {
      const { order } = await placeFree('PIX');
      await startPixPayment(userId, order.code);
      gw.getFails = true;
      expect(await handleMercadoPagoNotification(signedNotification([...gw.orders.keys()][0]))).toEqual({ httpStatus: 502, result: 'gateway_unavailable' });
    });

    it('sem assinatura secreta configurada: 503', async () => {
      delete process.env.MERCADOPAGO_WEBHOOK_SECRET;
      resetEnvCache();
      expect(await handleMercadoPagoNotification(signedNotification('ORD1'))).toMatchObject({ httpStatus: 503 });
    });

    it('rota HTTP: assinatura válida responde 200, inválida 401, JSON quebrado 400', async () => {
      const { order } = await placeFree('PIX');
      await startPixPayment(userId, order.code);
      const id = [...gw.orders.keys()][0];
      gw.set(id, 'processed', 'accredited');
      const n = signedNotification(id);
      const req = (headers: Record<string, string>, body = n.rawBody) =>
        new Request(`http://localhost/api/webhooks/mercadopago?data.id=${n.queryDataId}&type=order`, { method: 'POST', headers, body });
      expect((await webhookPOST(req({ 'x-signature': 'ts=1,v1=' + '0'.repeat(64), 'x-request-id': n.requestId! }))).status).toBe(401);
      expect((await webhookPOST(req({ 'x-signature': n.signatureHeader!, 'x-request-id': n.requestId! }, '{quebrado'))).status).toBe(400);
      const ok = await webhookPOST(req({ 'x-signature': n.signatureHeader!, 'x-request-id': n.requestId! }));
      expect(ok.status).toBe(200);
      expect(await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).toMatchObject({ status: 'CONFIRMED' });
    });
  });
});
