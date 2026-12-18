import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { ResendEmailSender } from '@/lib/notifications/resend';
import { WhatsAppCloudSender } from '@/lib/notifications/whatsapp-cloud';
import { orderEmail, orderWhatsApp, passwordResetEmail, type NoticeOrder, type OrderNoticeEvent } from '@/lib/notifications/templates';
import { describeError } from '@/lib/monitoring';

const reply = (status: number, body: unknown) => vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status }));
const EMAIL = { to: 'cliente@example.com', subject: 'Oi', html: '<p>Oi</p>', text: 'Oi', idempotencyKey: 'notice/1' };

const ORDER = {
  code: 'EC-ABCD2345', status: 'AWAITING_PAYMENT', paymentStatus: 'PENDING', customerName: '<b>Ana</b> Souza', customerEmail: 'a@example.com',
  subtotalCents: 10000, discountCents: 500, shippingStatus: 'PAID', shippingCents: 2000, shippingService: 'PAC', shippingDaysMax: 7, totalCents: 11500,
  paymentMethod: 'PIX', paymentDueAt: new Date('2026-12-20T15:00:00Z'), cancelReason: 'Motivo <script>x</script>',
  items: [{ id: 1, productName: 'Bota "A&B"', size: '38', quantity: 1, unitPriceCents: 10000, totalCents: 10000 }],
} as unknown as NoticeOrder;
const EVENTS: OrderNoticeEvent[] = ['ORDER_RECEIVED', 'PAYMENT_APPROVED', 'ORDER_EXPIRED', 'ORDER_CANCELLED', 'ORDER_SHIPPED', 'STORE_ORDER_PAID'];

describe('envio de e-mail (Resend)', () => {
  it('envia com chave de idempotência e devolve o id', async () => {
    const f = reply(200, { id: 'abc' });
    expect(await new ResendEmailSender({ apiKey: 're_x', from: 'Loja <l@example.com>', fetchImpl: f }).send(EMAIL)).toEqual({ ok: true, messageId: 'abc' });
    const [url, init] = f.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    expect((init!.headers as Record<string, string>)['Idempotency-Key']).toBe('notice/1');
  });
  it.each([[429, true], [500, true], [503, true], [422, false], [401, false], [403, false]])('HTTP %i: tenta de novo = %s', async (status, retryable) => {
    expect(await new ResendEmailSender({ apiKey: 're_x', from: 'l@example.com', fetchImpl: reply(status, { name: 'algum_erro' }) }).send(EMAIL)).toMatchObject({ ok: false, retryable });
  });
  it('conflito de chave: só repete quando é envio simultâneo', async () => {
    const send = (name: string) => new ResendEmailSender({ apiKey: 're_x', from: 'l@example.com', fetchImpl: reply(409, { name }) }).send(EMAIL);
    expect(await send('concurrent_idempotent_requests')).toMatchObject({ retryable: true });
    expect(await send('invalid_idempotent_request')).toMatchObject({ retryable: false });
  });
});

describe('envio por WhatsApp (Cloud API)', () => {
  const options = { accessToken: 'segredo', phoneNumberId: '123456', apiVersion: 'v27.0' };
  it('usa modelo, idioma e número com +55', async () => {
    const f = reply(200, { messages: [{ id: 'wamid.1' }] });
    expect(await new WhatsAppCloudSender({ ...options, fetchImpl: f }).sendTemplate({ phone: '15999998888', template: 'pedido_recebido', params: ['Ana', 'a\n\nb'] })).toEqual({ ok: true, messageId: 'wamid.1' });
    const [url, init] = f.mock.calls[0];
    expect(url).toBe('https://graph.facebook.com/v27.0/123456/messages');
    const body = JSON.parse(String(init!.body));
    expect(body).toMatchObject({ to: '+5515999998888', type: 'template', template: { name: 'pedido_recebido', language: { code: 'pt_BR' } } });
    expect(body.template.components[0].parameters[1].text).toBe('a b');
  });
  it('limite de uso tenta de novo; modelo inexistente não', async () => {
    const send = (code: number) => new WhatsAppCloudSender({ ...options, fetchImpl: reply(400, { error: { code } }) }).sendTemplate({ phone: '15999998888', template: 'x', params: [] });
    expect(await send(130429)).toEqual({ ok: false, code: 'META_130429', retryable: true });
    expect(await send(132001)).toEqual({ ok: false, code: 'META_132001', retryable: false });
  });
  it('sem resposta não repete (não dá para saber se já foi enviada)', async () => {
    const f = vi.fn<typeof fetch>(async () => { throw new Error('timeout'); });
    expect(await new WhatsAppCloudSender({ ...options, fetchImpl: f }).sendTemplate({ phone: '15999998888', template: 'x', params: [] })).toMatchObject({ ok: false, retryable: false });
  });
});

describe('textos dos avisos', () => {
  it.each(EVENTS)('%s: escapa HTML e não cita o provedor de pagamento', (event) => {
    const mail = orderEmail(event, ORDER);
    expect(mail.html).not.toMatch(/<b>Ana|<script>/);
    expect(mail.subject).toContain('EC-ABCD2345');
    expect(mail.html + mail.text).not.toMatch(/Mercado Pago|sem juros|undefined|null/);
  });
  it('pedido recebido informa o prazo e que não está pago', () => {
    expect(orderEmail('ORDER_RECEIVED', ORDER).text).toMatch(/ainda não está pago[\s\S]*20\/12\/2026, 12:00/);
    expect(orderEmail('ORDER_RECEIVED', { ...ORDER, paymentDueAt: null, shippingStatus: 'PENDING_QUOTE' }).text).not.toMatch(/cancelado automaticamente/);
  });
  it('redefinição de senha leva o link nas duas versões', () => {
    const mail = passwordResetEmail('Ana', 'https://loja.test/redefinir-senha?token=abc', 60);
    expect(mail.html).toContain('token=abc');
    expect(mail.text).toContain('token=abc');
  });
  it('os modelos do WhatsApp batem com docs/avisos.md (nome e quantidade de variáveis)', () => {
    const docs = readFileSync('docs/avisos.md', 'utf8').replace(/\r\n/g, '\n');
    for (const event of EVENTS) {
      const message = orderWhatsApp(event, ORDER);
      if (!message) continue;
      const body = docs.match(new RegExp(`### \`${message.template}\`[\\s\\S]*?\`\`\`text\\n([\\s\\S]*?)\\n\`\`\``))?.[1];
      expect(body, message.template).toBeTruthy();
      expect(new Set(body!.match(/\{\{\d+\}\}/g)).size, message.template).toBe(message.params.length);
      expect(body, 'a Meta não aceita variável no começo ou no fim').not.toMatch(/^\{\{|\}\}\s*$/);
    }
  });
});

describe('registro de erros', () => {
  it('nunca repassa a mensagem do erro (pode ter dados pessoais)', () => {
    const error = Object.assign(new Error('falhou para ana@example.com'), { code: 'P2002' });
    expect(describeError(error)).toMatchObject({ name: 'Error', code: 'P2002' });
    expect(JSON.stringify(describeError(error))).not.toContain('ana@example.com');
    expect(describeError('texto com ana@example.com')).toEqual({ name: 'string' });
  });
});
