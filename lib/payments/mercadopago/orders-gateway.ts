import { z } from 'zod';
import type {
  CreateGatewayOrderInput, GatewayErrorCode, GatewayInfo, GatewayOrder, GatewayResult, PaymentGateway,
} from '@/lib/payments/gateway';
import { amountToCents, centsToAmount } from '@/lib/payments/mercadopago/amount';

// Mercado Pago — Checkout Transparente via API de Orders (ADR-008). Formato conferido na
// documentação oficial (pt-BR), em 2026-12-18:
//  POST /v1/orders            (Authorization: Bearer, X-Idempotency-Key obrigatório) → 201
//  GET  /v1/orders/{id}
//  POST /v1/orders/{id}/cancel (só em `created` ou `action_required`)
// Pix: payment_method { id: "pix", type: "bank_transfer" }, exige payer.email e shipment.
// Cartão: payment_method { id: <bandeira>, type: "credit_card", token, installments }.

const amount = z.union([z.string(), z.number()]);

const paymentSchema = z.object({
  id: z.string().min(1).max(100),
  status: z.string().min(1).max(50),
  status_detail: z.string().max(80).nullish(),
  amount: amount,
  date_of_expiration: z.string().max(60).nullish(),
  payment_method: z.object({
    id: z.string().max(50).nullish(),
    type: z.string().max(50).nullish(),
    installments: z.number().int().nullish(),
    qr_code: z.string().max(5000).nullish(),
    qr_code_base64: z.string().max(200_000).nullish(),
    ticket_url: z.string().url().max(2000).nullish(),
  }).nullish(),
});

const orderSchema = z.object({
  id: z.string().min(1).max(100),
  status: z.string().min(1).max(50),
  status_detail: z.string().max(80).nullish(),
  external_reference: z.string().max(64).nullish(),
  total_amount: amount,
  total_paid_amount: amount.nullish(),
  transactions: z.object({ payments: z.array(paymentSchema).nullish() }).nullish(),
});

const MAX_BODY_BYTES = 500_000;

interface Options {
  accessToken: string;
  mode: 'sandbox' | 'production';
  baseUrl?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

const truncate = (v: string | null | undefined, max: number) => (v ?? '').trim().slice(0, max);

function normalize(raw: z.infer<typeof orderSchema>): GatewayOrder | null {
  const total = amountToCents(raw.total_amount);
  if (total === null) return null;
  const p = raw.transactions?.payments?.[0];
  let payment: GatewayOrder['payment'] = null;
  if (p) {
    const paymentAmount = amountToCents(p.amount);
    if (paymentAmount === null) return null;
    const pm = p.payment_method;
    const isPix = pm?.type === 'bank_transfer' || pm?.id === 'pix';
    payment = {
      id: p.id,
      status: p.status,
      statusDetail: p.status_detail ?? null,
      amountCents: paymentAmount,
      methodId: pm?.id ?? null,
      methodType: pm?.type ?? null,
      installments: pm?.installments ?? null,
      pix: isPix ? { qrCode: pm?.qr_code ?? null, qrCodeBase64: pm?.qr_code_base64 ?? null, ticketUrl: pm?.ticket_url ?? null } : null,
      expiresAt: p.date_of_expiration ?? null,
    };
  }
  return {
    id: raw.id,
    externalReference: raw.external_reference ?? null,
    status: raw.status,
    statusDetail: raw.status_detail ?? null,
    totalAmountCents: total,
    totalPaidAmountCents: amountToCents(raw.total_paid_amount ?? null),
    payment,
  };
}

export class MercadoPagoOrdersGateway implements PaymentGateway {
  readonly info: GatewayInfo;
  private readonly accessToken: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor({ accessToken, mode, baseUrl = 'https://api.mercadopago.com', timeoutMs = 10_000, fetchImpl = fetch }: Options) {
    this.info = { name: 'mercadopago-orders', mode };
    this.accessToken = accessToken;
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.timeoutMs = timeoutMs;
    this.fetchImpl = fetchImpl;
  }

  createOrder(input: CreateGatewayOrderInput) {
    return this.request('POST', '/v1/orders', input.idempotencyKey, buildCreateBody(input));
  }

  getOrder(id: string) {
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) return Promise.resolve(fail('INVALID_REQUEST', 'Identificador inválido.', false));
    return this.request('GET', `/v1/orders/${encodeURIComponent(id)}`);
  }

  cancelOrder(id: string, idempotencyKey: string) {
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) return Promise.resolve(fail('INVALID_REQUEST', 'Identificador inválido.', false));
    return this.request('POST', `/v1/orders/${encodeURIComponent(id)}/cancel`, idempotencyKey);
  }

  private async request(method: 'GET' | 'POST', path: string, idempotencyKey?: string, body?: unknown): Promise<GatewayResult<GatewayOrder>> {
    const headers: Record<string, string> = { Authorization: `Bearer ${this.accessToken}`, Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (idempotencyKey) headers['X-Idempotency-Key'] = idempotencyKey;

    let response: Response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        method, headers, body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(this.timeoutMs), redirect: 'error', cache: 'no-store',
      });
    } catch (error) {
      const name = error instanceof Error ? error.name : '';
      return fail('UNAVAILABLE', name === 'TimeoutError' || name === 'AbortError' ? 'Tempo esgotado na comunicação com o gateway.' : 'Falha de rede com o gateway.', true);
    }

    let text = '';
    try { text = await response.text(); } catch { return fail('UNAVAILABLE', 'Resposta interrompida.', true, response.status); }

    if (!response.ok) {
      // Nunca repassar o corpo inteiro: pode conter dados do pagador. Só um código curto.
      const code = errorCodeFrom(text);
      const status = response.status;
      const mapped: GatewayErrorCode = status === 404 ? 'NOT_FOUND' : status === 409 ? 'CONFLICT' : status >= 500 || status === 429 ? 'UNAVAILABLE' : status === 401 || status === 403 ? 'NOT_CONFIGURED' : 'INVALID_REQUEST';
      return fail(mapped, `Gateway respondeu ${status}${code ? ` (${code})` : ''}.`, mapped === 'UNAVAILABLE', status);
    }

    if (text.length > MAX_BODY_BYTES) return fail('INVALID_RESPONSE', 'Resposta grande demais.', false, response.status);
    let json: unknown;
    try { json = JSON.parse(text); } catch { return fail('INVALID_RESPONSE', 'Resposta não é JSON.', true, response.status); }
    const parsed = orderSchema.safeParse(json);
    if (!parsed.success) return fail('INVALID_RESPONSE', 'Resposta fora do formato esperado.', false, response.status);
    const order = normalize(parsed.data);
    if (!order) return fail('INVALID_RESPONSE', 'Valores fora do formato esperado.', false, response.status);
    return { ok: true, data: order };
  }
}

function fail(code: GatewayErrorCode, message: string, retryable: boolean, httpStatus?: number): GatewayResult<never> {
  return { ok: false, code, message, retryable, ...(httpStatus ? { httpStatus } : {}) };
}

/** Extrai só um código de erro curto e seguro do corpo de erro, se houver. */
function errorCodeFrom(text: string): string | null {
  try {
    const j = JSON.parse(text) as { errors?: { code?: unknown }[]; error?: unknown; code?: unknown };
    const candidate = j.errors?.[0]?.code ?? j.code ?? j.error;
    return typeof candidate === 'string' && /^[a-z0-9_.-]{1,60}$/i.test(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

export function buildCreateBody(input: CreateGatewayOrderInput) {
  const amount = centsToAmount(input.amountCents);
  const paymentMethod = input.method === 'PIX'
    ? { id: 'pix', type: 'bank_transfer' }
    : {
        id: input.card!.paymentMethodId,
        type: 'credit_card',
        token: input.card!.token,
        installments: input.card!.installments,
      };

  return {
    type: 'online',
    processing_mode: 'automatic',
    total_amount: amount,
    external_reference: input.externalReference,
    ...(input.description ? { description: truncate(input.description, 150) } : {}),
    payer: {
      email: truncate(input.payer.email, 128),
      ...(input.payer.firstName ? { first_name: truncate(input.payer.firstName, 60) } : {}),
      ...(input.payer.lastName ? { last_name: truncate(input.payer.lastName, 60) } : {}),
      ...(input.payer.identification ? { identification: { type: truncate(input.payer.identification.type, 10), number: truncate(input.payer.identification.number, 20) } } : {}),
    },
    ...(input.shipment
      ? {
          shipment: {
            address: {
              zip_code: truncate(input.shipment.zipCode, 8),
              street_name: truncate(input.shipment.streetName, 100),
              street_number: truncate(input.shipment.streetNumber, 10),
              neighborhood: truncate(input.shipment.neighborhood, 55),
              city: truncate(input.shipment.city, 40),
              state: truncate(input.shipment.state, 2),
              ...(input.shipment.complement ? { complement: truncate(input.shipment.complement, 60) } : {}),
            },
          },
        }
      : {}),
    transactions: { payments: [{ amount, payment_method: paymentMethod }] },
  };
}
