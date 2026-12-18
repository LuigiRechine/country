import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { amountToCents, centsToAmount } from '@/lib/payments/mercadopago/amount';
import { gatewayTypeMatches, mapGatewayOrderStatus } from '@/lib/payments/mercadopago/status';
import { buildManifest, verifyWebhookSignature } from '@/lib/payments/mercadopago/signature';
import { buildCreateBody, MercadoPagoOrdersGateway } from '@/lib/payments/mercadopago/orders-gateway';

const SECRET = 'segredo-de-teste-0123456789abcdef';
const sign = (manifest: string) => createHmac('sha256', SECRET).update(manifest).digest('hex');

describe('valores (centavos ↔ texto da API)', () => {
  it('converte sem erro de ponto flutuante', () => {
    expect(centsToAmount(0)).toBe('0.00');
    expect(centsToAmount(5)).toBe('0.05');
    expect(centsToAmount(37905)).toBe('379.05');
    expect(amountToCents('379.05')).toBe(37905);
    expect(amountToCents('50')).toBe(5000);
    expect(amountToCents('50.5')).toBe(5050);
    expect(amountToCents(19.9)).toBe(1990);
  });
  it('recusa formatos inválidos', () => {
    expect(amountToCents('-1.00')).toBeNull();
    expect(amountToCents('1.005')).toBeNull();
    expect(amountToCents('abc')).toBeNull();
    expect(() => centsToAmount(1.5)).toThrow();
    expect(() => centsToAmount(-1)).toThrow();
  });
});

describe('mapeamento de status (sem estados novos)', () => {
  const map = (status: string, statusDetail: string | null = null) => mapGatewayOrderStatus({ status, statusDetail });
  it('aprovado, pendente, recusado, cancelado, reembolsado', () => {
    expect(map('processed', 'accredited')).toEqual({ kind: 'status', status: 'APPROVED' });
    expect(map('processed', 'partially_refunded')).toEqual({ kind: 'status', status: 'APPROVED' });
    expect(map('action_required', 'waiting_transfer')).toEqual({ kind: 'status', status: 'PENDING' });
    expect(map('created', 'created')).toEqual({ kind: 'status', status: 'PENDING' });
    expect(map('processing', 'in_process')).toEqual({ kind: 'status', status: 'IN_PROCESS' });
    expect(map('failed', 'rejected_by_issuer')).toEqual({ kind: 'status', status: 'REJECTED' });
    expect(map('canceled', 'expired')).toEqual({ kind: 'status', status: 'CANCELLED' });
    expect(map('refunded', 'refunded')).toEqual({ kind: 'status', status: 'REFUNDED' });
  });
  it('contestação vai para análise e status desconhecido não altera nada', () => {
    expect(map('charged_back', 'in_process')).toEqual({ kind: 'review', reason: 'CHARGEBACK' });
    expect(map('processed', 'algo_novo')).toEqual({ kind: 'unknown' });
    expect(map('qualquer')).toEqual({ kind: 'unknown' });
  });
  it('confere o tipo do meio de pagamento', () => {
    const p = (methodId: string, methodType: string) => ({ id: '1', status: 'processed', statusDetail: null, amountCents: 1, methodId, methodType, installments: 1, pix: null, expiresAt: null });
    expect(gatewayTypeMatches('PIX', p('pix', 'bank_transfer'))).toBe(true);
    expect(gatewayTypeMatches('PIX', p('account_money', 'account_money'))).toBe(false);
    expect(gatewayTypeMatches('CREDIT_CARD', p('visa', 'credit_card'))).toBe(true);
    expect(gatewayTypeMatches('CREDIT_CARD', p('debvisa', 'debit_card'))).toBe(false);
    expect(gatewayTypeMatches('CREDIT_CARD', null)).toBe(false);
  });
});

describe('assinatura das notificações', () => {
  const ts = '1742505638';
  const manifest = buildManifest('ORD01ABC', 'req-123', ts);

  it('monta o manifesto igual ao SDK oficial', () => {
    expect(manifest).toBe('id:ORD01ABC;request-id:req-123;ts:1742505638;');
    expect(buildManifest(null, 'req-123', ts)).toBe('request-id:req-123;ts:1742505638;');
  });
  it('aceita assinatura válida e recusa adulterações', () => {
    const header = `ts=${ts},v1=${sign(manifest)}`;
    expect(verifyWebhookSignature({ signatureHeader: header, requestId: 'req-123', dataId: 'ORD01ABC', secret: SECRET })).toEqual({ valid: true });
    expect(verifyWebhookSignature({ signatureHeader: header, requestId: 'req-123', dataId: 'ORD99999', secret: SECRET })).toMatchObject({ valid: false, reason: 'SIGNATURE_MISMATCH' });
    expect(verifyWebhookSignature({ signatureHeader: header, requestId: 'outro', dataId: 'ORD01ABC', secret: SECRET })).toMatchObject({ valid: false });
    expect(verifyWebhookSignature({ signatureHeader: header, requestId: 'req-123', dataId: 'ORD01ABC', secret: 'outro-segredo-0123456789' })).toMatchObject({ valid: false });
  });
  it('id alfanumérico em maiúsculas: assinatura feita com o id em minúsculas é aceita', () => {
    // Caso real do sandbox (2026-12-18): id "ORDTST01…" na URL, assinatura calculada em minúsculas.
    const header = `ts=${ts},v1=${sign(buildManifest('ordtst01abc', 'req-9', ts))}`;
    expect(verifyWebhookSignature({ signatureHeader: header, requestId: 'req-9', dataId: 'ORDTST01ABC', secret: SECRET })).toEqual({ valid: true });
    expect(verifyWebhookSignature({ signatureHeader: header, requestId: 'req-9', dataId: 'ORDTST01ABD', secret: SECRET })).toMatchObject({ valid: false });
  });

  it('recusa cabeçalho ausente ou malformado', () => {
    expect(verifyWebhookSignature({ signatureHeader: null, requestId: 'r', dataId: 'd', secret: SECRET })).toMatchObject({ reason: 'MISSING_SIGNATURE' });
    expect(verifyWebhookSignature({ signatureHeader: 'ts=1', requestId: 'r', dataId: 'd', secret: SECRET })).toMatchObject({ reason: 'MALFORMED_SIGNATURE' });
    expect(verifyWebhookSignature({ signatureHeader: 'v1=zz,ts=abc', requestId: 'r', dataId: 'd', secret: SECRET })).toMatchObject({ reason: 'MALFORMED_SIGNATURE' });
  });
});

describe('cliente da API de Orders', () => {
  const orderJson = {
    id: 'ORD01TESTE', status: 'action_required', status_detail: 'waiting_transfer', external_reference: 'EC-ABCD1234',
    total_amount: '50.00', total_paid_amount: '0.00',
    transactions: { payments: [{ id: 'PAY01', status: 'action_required', status_detail: 'waiting_transfer', amount: '50.00', date_of_expiration: '2026-12-19T12:00:00.000-03:00',
      payment_method: { id: 'pix', type: 'bank_transfer', qr_code: '000201abc', qr_code_base64: 'iVBOR', ticket_url: 'https://www.mercadopago.com.br/payments/1/ticket' } }] },
  };

  function fakeFetch(status: number, body: unknown, calls: { url: string; init: RequestInit }[] = []) {
    return (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
    }) as unknown as typeof fetch;
  }

  it('cria o Pix com chave de idempotência e valores em texto', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const gw = new MercadoPagoOrdersGateway({ accessToken: 'APP_USR-token-de-teste', mode: 'sandbox', fetchImpl: fakeFetch(201, orderJson, calls) });
    const result = await gw.createOrder({ idempotencyKey: 'chave-1', externalReference: 'EC-ABCD1234', amountCents: 5000, method: 'PIX', payer: { email: 'cliente@example.com' } });
    expect(result).toMatchObject({ ok: true, data: { id: 'ORD01TESTE', totalAmountCents: 5000, payment: { amountCents: 5000, methodType: 'bank_transfer', pix: { qrCode: '000201abc' } } } });
    expect(calls[0].url).toBe('https://api.mercadopago.com/v1/orders');
    const headers = calls[0].init.headers as Record<string, string>;
    expect(headers['X-Idempotency-Key']).toBe('chave-1');
    expect(headers.Authorization).toBe('Bearer APP_USR-token-de-teste');
    const body = JSON.parse(String(calls[0].init.body));
    expect(body).toMatchObject({ type: 'online', processing_mode: 'automatic', total_amount: '50.00', external_reference: 'EC-ABCD1234',
      transactions: { payments: [{ amount: '50.00', payment_method: { id: 'pix', type: 'bank_transfer' } }] } });
  });

  it('cartão: só crédito, com token e parcelas', () => {
    const body = buildCreateBody({ idempotencyKey: 'k', externalReference: 'EC-ABCD1234', amountCents: 39900, method: 'CREDIT_CARD',
      card: { token: 'tok_abcdefghijklmnop', paymentMethodId: 'master', installments: 10 }, payer: { email: 'a@b.com' } });
    expect(body.transactions.payments[0].payment_method).toEqual({ id: 'master', type: 'credit_card', token: 'tok_abcdefghijklmnop', installments: 10 });
  });

  it('erros: 4xx definitivo, 5xx e rede temporários, sem vazar o corpo', async () => {
    const mk = (s: number, b: unknown) => new MercadoPagoOrdersGateway({ accessToken: 'x'.repeat(30), mode: 'sandbox', fetchImpl: fakeFetch(s, b) });
    const bad = await mk(400, { errors: [{ code: 'invalid_total_amount', message: 'dados do pagador: fulano@x.com' }] }).getOrder('ORD1');
    expect(bad).toMatchObject({ ok: false, code: 'INVALID_REQUEST', retryable: false });
    expect(bad.ok === false && bad.message).not.toContain('fulano');
    expect(await mk(503, 'x').getOrder('ORD1')).toMatchObject({ ok: false, code: 'UNAVAILABLE', retryable: true });
    expect(await mk(404, {}).getOrder('ORD1')).toMatchObject({ ok: false, code: 'NOT_FOUND' });
    expect(await mk(200, { id: 'x' }).getOrder('ORD1')).toMatchObject({ ok: false, code: 'INVALID_RESPONSE' });
    const offline = new MercadoPagoOrdersGateway({ accessToken: 'x'.repeat(30), mode: 'sandbox', fetchImpl: (async () => { throw new TypeError('fetch failed'); }) as unknown as typeof fetch });
    expect(await offline.getOrder('ORD1')).toMatchObject({ ok: false, code: 'UNAVAILABLE', retryable: true });
    expect(await offline.getOrder('../../users/me')).toMatchObject({ ok: false, code: 'INVALID_REQUEST' });
  });
});
