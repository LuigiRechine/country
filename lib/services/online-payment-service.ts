import { createHash } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '@/lib/db/client';
import { lockOrder } from '@/lib/db/locks';
import { AppError } from '@/lib/errors';
import { env } from '@/lib/env';
import { COMMERCE } from '@/config/commerce';
import { getPaymentGateway } from '@/lib/payments';
import type { GatewayOrder, PaymentGateway } from '@/lib/payments/gateway';
import { gatewayTypeMatches, mapGatewayOrderStatus } from '@/lib/payments/mercadopago/status';
import { verifyWebhookSignature } from '@/lib/payments/mercadopago/signature';
import { applyPaymentUpdate, recordPaymentReview } from '@/lib/services/payment-service';
import type { Order, Payment, Prisma } from '@/generated/prisma/client';
import type { PaymentStatus } from '@/generated/prisma/enums';

// Pagamento online (Mercado Pago, API de Orders — ADR-008).
// Regras:
//  • O valor cobrado é SEMPRE o total do pedido gravado no servidor (RN-012).
//  • Só há pagamento online com total definitivo: frete "a calcular" segue pelo WhatsApp.
//  • A forma de pagamento é a do pedido (o desconto PIX depende dela, RN-004/RN-011).
//  • O status vem SEMPRE da API do gateway, nunca do navegador nem do corpo da notificação.
//  • Dados de cartão nunca passam por aqui em claro: só o token do formulário seguro.

const PROVIDER = 'MERCADO_PAGO' as const;
/** Uma tentativa sem resposta do gateway bloqueia novas tentativas de cartão por este tempo. */
const IN_FLIGHT_WINDOW_MS = 10 * 60_000;
/** Intervalo mínimo entre consultas disparadas pela tela do pedido. */
const REFRESH_MIN_INTERVAL_MS = 4_000;

export type IneligibleReason = 'NOT_CONFIGURED' | 'SHIPPING_PENDING' | 'ALREADY_PAID' | 'NOT_AWAITING_PAYMENT' | 'INVALID_TOTAL' | 'DEADLINE_PASSED';

export interface PixView { qrCode: string | null; qrCodeBase64: string | null; ticketUrl: string | null; expiresAt: string | null }

export interface PaymentPanel {
  eligible: boolean;
  reason: IneligibleReason | null;
  method: 'PIX' | 'CREDIT_CARD';
  amountCents: number;
  orderStatus: Order['status'];
  paymentStatus: PaymentStatus;
  attempt: { status: PaymentStatus; failureReason: string | null; pix: PixView | null } | null;
}

type OrderWithPayments = Order & { payments: Payment[] };

// ─── Elegibilidade e visão para a tela ────────────────────────────────────────

export function onlinePaymentEligibility(order: OrderWithPayments, gateway: PaymentGateway = getPaymentGateway()): IneligibleReason | null {
  if (gateway.info.mode === 'not_configured') return 'NOT_CONFIGURED';
  if (order.paymentStatus === 'APPROVED' || order.payments.some((p) => p.status === 'APPROVED')) return 'ALREADY_PAID';
  if (order.status !== 'AWAITING_PAYMENT') return 'NOT_AWAITING_PAYMENT';
  if (order.paymentDueAt && order.paymentDueAt.getTime() <= Date.now()) return 'DEADLINE_PASSED';
  if (order.shippingStatus === 'PENDING_QUOTE') return 'SHIPPING_PENDING';
  if (!Number.isInteger(order.totalCents) || order.totalCents <= 0) return 'INVALID_TOTAL';
  return null;
}

const latestOnlineAttempt = (order: OrderWithPayments) =>
  order.payments
    .filter((p) => p.provider === PROVIDER)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0] ?? null;

function pixFromPayload(payload: unknown): PixView | null {
  const p = payload as { pix?: { qrCode?: unknown; qrCodeBase64?: unknown; ticketUrl?: unknown }; expiresAt?: unknown } | null;
  if (!p?.pix) return null;
  const s = (v: unknown) => (typeof v === 'string' ? v : null);
  return { qrCode: s(p.pix.qrCode), qrCodeBase64: s(p.pix.qrCodeBase64), ticketUrl: s(p.pix.ticketUrl), expiresAt: s(p.expiresAt) };
}

export function buildPaymentPanel(order: OrderWithPayments): PaymentPanel {
  const reason = onlinePaymentEligibility(order);
  const attempt = latestOnlineAttempt(order);
  return {
    eligible: reason === null,
    reason,
    method: order.paymentMethod,
    amountCents: order.totalCents,
    orderStatus: order.status,
    paymentStatus: order.paymentStatus,
    attempt: attempt
      ? { status: attempt.status, failureReason: publicFailure(attempt.failureReason), pix: attempt.status === 'PENDING' ? pixFromPayload(attempt.gatewayPayload) : null }
      : null,
  };
}

/** Converte o motivo técnico em algo seguro de mostrar (sem detalhes internos). */
function publicFailure(reason: string | null): string | null {
  if (!reason) return null;
  if (reason.startsWith('DIVERGENCE')) return 'REVIEW';
  return reason.startsWith('GATEWAY_') ? 'GATEWAY_ERROR' : reason.slice(0, 60);
}

async function loadOwnedOrder(userId: string, code: string): Promise<OrderWithPayments> {
  const order = await prisma.order.findFirst({ where: { userId, code }, include: { payments: true } });
  // Pedido de outro cliente: mesma resposta de "não existe".
  if (!order) throw new AppError('ORDER_NOT_FOUND', 'Pedido não encontrado.', 404);
  return order;
}

function assertEligible(order: OrderWithPayments, gateway: PaymentGateway) {
  const reason = onlinePaymentEligibility(order, gateway);
  if (!reason) return;
  const messages: Record<IneligibleReason, [number, string]> = {
    NOT_CONFIGURED: [503, 'O pagamento online está indisponível no momento. Combine o pagamento pelo WhatsApp.'],
    SHIPPING_PENDING: [409, 'O frete deste pedido ainda será calculado pela loja. Combine o pagamento pelo WhatsApp.'],
    ALREADY_PAID: [409, 'Este pedido já está pago.'],
    NOT_AWAITING_PAYMENT: [409, 'Este pedido não está aguardando pagamento.'],
    DEADLINE_PASSED: [409, 'O prazo para pagar este pedido terminou. Faça um novo pedido, se ainda quiser os produtos.'],
    INVALID_TOTAL: [409, 'O total deste pedido não permite pagamento online.'],
  };
  const [status, message] = messages[reason];
  throw new AppError(`PAYMENT_${reason}`, message, status);
}

// ─── Pix ─────────────────────────────────────────────────────────────────────

export async function startPixPayment(userId: string, code: string): Promise<PaymentPanel> {
  const gateway = getPaymentGateway();
  const order = await loadOwnedOrder(userId, code);
  assertEligible(order, gateway);
  if (order.paymentMethod !== 'PIX') throw new AppError('PAYMENT_METHOD_MISMATCH', 'Este pedido foi registrado para pagamento com cartão.', 409);

  // Já existe um Pix válido: reaproveita (nunca gera dois QR Codes para o mesmo pedido).
  const current = latestOnlineAttempt(order);
  if (current?.method === 'PIX' && current.status === 'PENDING' && current.gatewayTransactionId && !pixExpired(current)) {
    return buildPaymentPanel(order);
  }

  const attempt = await reserveAttempt(order, 'PIX', null);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true, name: true } });
  const [firstName, ...rest] = user.name.trim().split(/\s+/);
  const result = await gateway.createOrder({
    idempotencyKey: attempt.id,
    externalReference: order.code,
    amountCents: attempt.amountCents,
    method: 'PIX',
    payer: { email: user.email, firstName, lastName: rest.join(' ') || undefined },
    shipment: {
      zipCode: order.shipCep, streetName: order.shipStreet, streetNumber: order.shipNumber, neighborhood: order.shipDistrict,
      city: order.shipCity, state: order.shipState, complement: order.shipComplement,
    },
    description: `Pedido ${order.code}`,
  });
  await handleCreateResult(attempt, result);
  return buildPaymentPanel(await loadOwnedOrder(userId, code));
}

function pixExpired(payment: Payment) {
  const expiresAt = pixFromPayload(payment.gatewayPayload)?.expiresAt;
  if (!expiresAt) return false;
  const t = Date.parse(expiresAt);
  return Number.isFinite(t) && t < Date.now() + 60_000;
}

// ─── Cartão ──────────────────────────────────────────────────────────────────

/** Dados vindos do formulário seguro de cartão (já tokenizados). Nada disso é gravado. */
export const cardPaymentSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{16,128}$/),
  paymentMethodId: z.string().regex(/^[a-z0-9_-]{2,30}$/),
  /** Tipo informado pelo formulário: só cartão de CRÉDITO é aceito (RN-006). */
  paymentTypeId: z.literal('credit_card'),
  installments: z.number().int().min(1).max(COMMERCE.maxCardInstallments),
  payer: z.object({
    email: z.string().email().max(128),
    identification: z.object({ type: z.string().regex(/^[A-Za-z]{2,10}$/), number: z.string().regex(/^[0-9A-Za-z.\-/]{3,20}$/) }).optional(),
  }),
});
export type CardPaymentInput = z.infer<typeof cardPaymentSchema>;

export async function payWithCard(userId: string, code: string, input: CardPaymentInput): Promise<PaymentPanel> {
  const gateway = getPaymentGateway();
  const order = await loadOwnedOrder(userId, code);
  assertEligible(order, gateway);
  if (order.paymentMethod !== 'CREDIT_CARD') throw new AppError('PAYMENT_METHOD_MISMATCH', 'Este pedido foi registrado para pagamento via PIX.', 409);

  const attempt = await reserveAttempt(order, 'CREDIT_CARD', input.installments);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true } });
  const [firstName, ...rest] = user.name.trim().split(/\s+/);
  const result = await gateway.createOrder({
    idempotencyKey: attempt.id,
    externalReference: order.code,
    amountCents: attempt.amountCents,
    method: 'CREDIT_CARD',
    card: { token: input.token, paymentMethodId: input.paymentMethodId, installments: input.installments },
    payer: { email: input.payer.email, firstName, lastName: rest.join(' ') || undefined, identification: input.payer.identification },
    description: `Pedido ${order.code}`,
  });
  await handleCreateResult(attempt, result);
  return buildPaymentPanel(await loadOwnedOrder(userId, code));
}

// ─── Tentativas ──────────────────────────────────────────────────────────────

/**
 * Reserva (ou reaproveita) a linha da tentativa ANTES de chamar o gateway. O id da linha é a
 * chave de idempotência: repetir a chamada nunca gera uma segunda cobrança.
 */
async function reserveAttempt(order: OrderWithPayments, method: 'PIX' | 'CREDIT_CARD', installments: number | null) {
  return prisma.$transaction(async (tx) => {
    await lockOrder(tx, order.id);
    const fresh = await tx.order.findUniqueOrThrow({ where: { id: order.id }, include: { payments: true } });
    const reason = onlinePaymentEligibility(fresh);
    if (reason) assertEligible(fresh, getPaymentGateway());

    const pendingWithoutAnswer = fresh.payments.find((p) =>
      p.provider === PROVIDER && p.method === method && p.status === 'PENDING' && !p.gatewayTransactionId
      && Date.now() - p.createdAt.getTime() < IN_FLIGHT_WINDOW_MS);
    if (pendingWithoutAnswer) {
      // Pix: mesma chave → o gateway devolve o mesmo pedido. Cartão: o token é de uso único,
      // então uma tentativa ainda sem resposta impede outra (evita cobrança dupla).
      if (method === 'PIX') return pendingWithoutAnswer;
      throw new AppError('PAYMENT_IN_PROGRESS', 'Já existe uma tentativa de pagamento em andamento. Aguarde alguns minutos antes de tentar de novo.', 409);
    }
    return tx.payment.create({
      data: { orderId: fresh.id, provider: PROVIDER, method, status: 'PENDING', amountCents: fresh.totalCents, installments },
    });
  });
}

async function handleCreateResult(attempt: Payment, result: Awaited<ReturnType<PaymentGateway['createOrder']>>) {
  if (!result.ok) {
    if (!result.retryable) {
      // Recusa definitiva dos dados: encerra a tentativa (o cliente pode tentar de novo).
      await prisma.payment.update({ where: { id: attempt.id }, data: { status: 'CANCELLED', failureReason: `GATEWAY_${result.code}` } });
      console.warn(`[pagamentos] tentativa ${attempt.id} recusada pelo gateway: ${result.code} ${result.httpStatus ?? ''}`);
      throw new AppError('PAYMENT_GATEWAY_REJECTED', 'Não foi possível iniciar o pagamento com esses dados. Confira e tente novamente.', 422);
    }
    // Falha de comunicação: a tentativa continua aberta; a notificação ou uma nova consulta
    // vão associá-la ao pedido do gateway, se ele tiver sido criado.
    console.warn(`[pagamentos] tentativa ${attempt.id} sem resposta do gateway: ${result.code}`);
    throw new AppError('PAYMENT_GATEWAY_UNAVAILABLE', 'Não conseguimos falar com o serviço de pagamento agora. Tente novamente em instantes.', 502);
  }
  await prisma.payment.update({ where: { id: attempt.id }, data: { gatewayTransactionId: result.data.id } });
  await applyGatewayOrder(result.data, 'order.created');
}

// ─── Sincronização (fonte da verdade: a API do gateway) ─────────────────────

export type SyncResult = 'applied' | 'unchanged' | 'unknown_order' | 'ignored';

/** Aplica o estado de um pedido do gateway, conferindo pedido, valor e forma de pagamento. */
export async function applyGatewayOrder(gw: GatewayOrder, source: string): Promise<SyncResult> {
  let payment = await prisma.payment.findUnique({
    where: { provider_gatewayTransactionId: { provider: PROVIDER, gatewayTransactionId: gw.id } },
    include: { order: true },
  });
  if (!payment) payment = await attachOrphanAttempt(gw);
  if (!payment) return 'unknown_order';
  const order = payment.order;

  const mapped = mapGatewayOrderStatus(gw);
  if (mapped.kind === 'unknown') {
    console.warn(`[pagamentos] status desconhecido do gateway: ${gw.status}/${gw.statusDetail ?? '-'}`);
    return 'ignored';
  }
  if (mapped.kind === 'review') {
    await recordPaymentReview(PROVIDER, `mp:${gw.id}:${gw.status}:${gw.statusDetail ?? ''}`, order.id, 'PAYMENT_CHARGEBACK',
      'Contestação aberta no pagamento: a loja precisa analisar.');
    return 'applied';
  }

  // Conferências de integridade: nada é aprovado se algo não bater.
  const problems: string[] = [];
  if (gw.externalReference !== order.code) problems.push('REFERENCE');
  if (gw.totalAmountCents !== payment.amountCents || (gw.payment && gw.payment.amountCents !== payment.amountCents)) problems.push('AMOUNT');
  if (payment.amountCents !== order.totalCents) problems.push('ORDER_TOTAL');
  if (!gatewayTypeMatches(payment.method, gw.payment)) problems.push('METHOD');
  if (payment.method === 'CREDIT_CARD' && (gw.payment?.installments ?? 1) > COMMERCE.maxCardInstallments) problems.push('INSTALLMENTS');

  let status = mapped.status;
  let failureReason: string | null = status === 'REJECTED' || status === 'CANCELLED' ? (gw.payment?.statusDetail ?? gw.statusDetail ?? null) : null;
  if (problems.length) {
    failureReason = `DIVERGENCE:${problems.join(',')}`;
    if (status === 'APPROVED') status = 'IN_PROCESS'; // retido para análise, nunca confirmado
    await recordPaymentReview(PROVIDER, `mp:${gw.id}:divergence:${problems.join(',')}:${gw.status}`, order.id, 'PAYMENT_DIVERGENCE',
      'Pagamento com divergência em relação ao pedido: a loja precisa analisar antes de confirmar.');
    console.warn(`[pagamentos] divergência no pedido ${order.code}: ${problems.join(',')}`);
  }

  const result = await applyPaymentUpdate({
    provider: PROVIDER,
    eventId: `mp:${gw.id}:${gw.status}:${gw.statusDetail ?? ''}:${gw.totalPaidAmountCents ?? ''}:${problems.join(',')}`,
    eventType: source,
    orderCode: order.code,
    paymentId: payment.id,
    status,
    gatewayTransactionId: gw.id,
    installments: payment.method === 'CREDIT_CARD' ? (gw.payment?.installments ?? payment.installments) : null,
    failureReason,
    payload: sanitizedPayload(gw),
    eventPayload: sanitizedPayload(gw, false),
  });
  return result.applied ? 'applied' : result.duplicate ? 'unchanged' : 'unchanged';
}

/**
 * Pedido do gateway que não conhecemos pelo id (ex.: a resposta da criação se perdeu):
 * associa à tentativa aberta do mesmo pedido e forma de pagamento, se houver uma.
 */
async function attachOrphanAttempt(gw: GatewayOrder) {
  if (!gw.externalReference) return null;
  const order = await prisma.order.findUnique({ where: { code: gw.externalReference }, select: { id: true } });
  if (!order) return null;
  const method = gw.payment?.methodType === 'bank_transfer' ? 'PIX' : gw.payment?.methodType === 'credit_card' ? 'CREDIT_CARD' : null;
  if (!method) return null;
  const open = await prisma.payment.findFirst({
    where: { orderId: order.id, provider: PROVIDER, method, gatewayTransactionId: null, status: 'PENDING' },
    orderBy: { createdAt: 'desc' },
  });
  if (!open) return null;
  return prisma.payment.update({ where: { id: open.id }, data: { gatewayTransactionId: gw.id }, include: { order: true } });
}

/** Só o necessário para operar e auditar: sem dados do pagador nem do cartão. */
function sanitizedPayload(gw: GatewayOrder, includePix = true): Prisma.InputJsonValue {
  return {
    gatewayOrderId: gw.id,
    status: gw.status,
    statusDetail: gw.statusDetail,
    totalAmountCents: gw.totalAmountCents,
    totalPaidAmountCents: gw.totalPaidAmountCents,
    payment: gw.payment
      ? { id: gw.payment.id, status: gw.payment.status, statusDetail: gw.payment.statusDetail, methodId: gw.payment.methodId, methodType: gw.payment.methodType, installments: gw.payment.installments }
      : null,
    expiresAt: gw.payment?.expiresAt ?? null,
    ...(includePix && gw.payment?.pix ? { pix: gw.payment.pix } : {}),
  };
}

/** Consulta o gateway para o pedido do próprio cliente (tela do pedido aguardando pagamento). */
export async function refreshPaymentForUser(userId: string, code: string): Promise<PaymentPanel> {
  const order = await loadOwnedOrder(userId, code);
  const attempt = latestOnlineAttempt(order);
  const gateway = getPaymentGateway();
  const waiting = attempt?.gatewayTransactionId && (attempt.status === 'PENDING' || attempt.status === 'IN_PROCESS');
  if (waiting && gateway.info.mode !== 'not_configured' && Date.now() - attempt.updatedAt.getTime() >= REFRESH_MIN_INTERVAL_MS) {
    await prisma.payment.update({ where: { id: attempt.id }, data: { updatedAt: new Date() } }); // limita a frequência
    const result = await gateway.getOrder(attempt.gatewayTransactionId!);
    if (result.ok) await applyGatewayOrder(result.data, 'order.refresh');
    else console.warn(`[pagamentos] consulta do pedido ${order.code} falhou: ${result.code}`);
    return buildPaymentPanel(await loadOwnedOrder(userId, code));
  }
  return buildPaymentPanel(order);
}

// ─── Encerramento (prazo vencido ou cancelamento) ────────────────────────────

/**
 * `closed`: nada mais pode ser pago. `paid`: foi pago. `busy`: em análise ou sem resposta agora.
 * `review`: retido por divergência, a loja decide. `unreachable`: não há como consultar o gateway.
 */
export type CloseAttemptsResult = 'closed' | 'paid' | 'busy' | 'review' | 'unreachable';

/**
 * Encerra no gateway as cobranças abertas de um pedido, para que um Pix antigo não seja pago
 * depois do cancelamento. Confere a situação real antes e depois; na dúvida, devolve `busy`.
 */
export async function closeOpenPaymentAttempts(orderId: string): Promise<CloseAttemptsResult> {
  const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId }, include: { payments: true } });
  if (order.payments.some((p) => p.status === 'APPROVED')) return 'paid';
  const open = order.payments.filter((p) => p.provider === PROVIDER && (p.status === 'PENDING' || p.status === 'IN_PROCESS'));
  const gateway = getPaymentGateway();
  let busy = false;
  let unreachable = false;
  for (const attempt of open) {
    if (!attempt.gatewayTransactionId) {
      // Nunca houve resposta do gateway. Recente: pode estar em andamento. Antiga: sem cobrança
      // conhecida (se for paga mesmo assim, vira o alerta de pagamento em pedido cancelado).
      if (Date.now() - attempt.createdAt.getTime() < IN_FLIGHT_WINDOW_MS) busy = true;
      else await prisma.payment.updateMany({ where: { id: attempt.id, status: 'PENDING', gatewayTransactionId: null }, data: { status: 'CANCELLED', failureReason: 'GATEWAY_NO_ANSWER' } });
      continue;
    }
    const current = await gateway.getOrder(attempt.gatewayTransactionId);
    if (!current.ok) {
      // O gateway não conhece essa cobrança: não há o que pagar.
      if (current.code === 'NOT_FOUND') await prisma.payment.updateMany({ where: { id: attempt.id, status: { in: ['PENDING', 'IN_PROCESS'] } }, data: { status: 'CANCELLED', failureReason: 'GATEWAY_NOT_FOUND' } });
      else if (current.retryable) busy = true;
      else unreachable = true;
      continue;
    }
    await applyGatewayOrder(current.data, 'order.close');
    const before = mapGatewayOrderStatus(current.data);
    if (before.kind !== 'status' || before.status !== 'PENDING') continue;
    const cancelled = await gateway.cancelOrder(attempt.gatewayTransactionId, `cancel-${attempt.id}`);
    // Pode ter sido paga neste instante: o que vale é consultar de novo.
    const final = cancelled.ok ? cancelled : await gateway.getOrder(attempt.gatewayTransactionId);
    if (final.ok) await applyGatewayOrder(final.data, 'order.close');
    else busy = true;
  }
  if (open.length === 0) return 'closed';
  const statuses = await prisma.payment.findMany({ where: { orderId, provider: PROVIDER }, select: { status: true, failureReason: true } });
  if (statuses.some((p) => p.status === 'APPROVED')) return 'paid';
  const stillOpen = statuses.filter((p) => p.status === 'PENDING' || p.status === 'IN_PROCESS');
  if (stillOpen.some((p) => p.failureReason?.startsWith('DIVERGENCE'))) return 'review';
  if (unreachable) return 'unreachable';
  return busy || stillOpen.length > 0 ? 'busy' : 'closed';
}

// ─── Notificações (webhook) ──────────────────────────────────────────────────

const notificationSchema = z.object({
  type: z.string().max(60),
  action: z.string().max(80).optional(),
  live_mode: z.boolean().optional(),
  data: z.object({ id: z.union([z.string(), z.number()]).transform(String) }),
});

export interface WebhookInput {
  rawBody: string;
  signatureHeader: string | null;
  requestId: string | null;
  /** Valor CRU do parâmetro `data.id` da URL. */
  queryDataId: string | null;
}

export interface WebhookOutcome { httpStatus: number; result: string }

/**
 * Processa uma notificação: valida a assinatura, consulta o pedido na API (fonte da verdade)
 * e aplica o estado. Responde 2xx para tudo que não adianta reenviar; 5xx só para falhas
 * temporárias (o gateway reenvia).
 */
export async function handleMercadoPagoNotification(input: WebhookInput): Promise<WebhookOutcome> {
  const e = env();
  if (!e.MERCADOPAGO_WEBHOOK_SECRET) return { httpStatus: 503, result: 'not_configured' };
  if (input.rawBody.length > 100_000) return { httpStatus: 413, result: 'too_large' };

  let body: z.infer<typeof notificationSchema>;
  try {
    const parsed = notificationSchema.safeParse(JSON.parse(input.rawBody));
    if (!parsed.success) return { httpStatus: 400, result: 'invalid_body' };
    body = parsed.data;
  } catch {
    return { httpStatus: 400, result: 'invalid_json' };
  }

  const dataId = input.queryDataId ?? body.data.id;
  const check = verifyWebhookSignature({ signatureHeader: input.signatureHeader, requestId: input.requestId, dataId, secret: e.MERCADOPAGO_WEBHOOK_SECRET });
  if (!check.valid) return { httpStatus: 401, result: check.reason.toLowerCase() };
  if (dataId.toLowerCase() !== body.data.id.toLowerCase()) return { httpStatus: 400, result: 'id_mismatch' };

  if (body.type !== 'order') return { httpStatus: 200, result: 'ignored_type' };
  if (e.MERCADOPAGO_MODE === 'sandbox' && body.live_mode === true) {
    console.warn('[pagamentos] notificação de produção recebida em sandbox: ignorada');
    return { httpStatus: 200, result: 'ignored_live_mode' };
  }

  const gateway = getPaymentGateway();
  const fetched = await gateway.getOrder(body.data.id);
  if (!fetched.ok) {
    if (fetched.retryable) return { httpStatus: 502, result: 'gateway_unavailable' };
    return { httpStatus: 200, result: `ignored_${fetched.code.toLowerCase()}` };
  }
  const outcome = await applyGatewayOrder(fetched.data, body.action ?? 'order.notification');
  return { httpStatus: 200, result: outcome };
}

/** Identificador estável de uma notificação (para logs; não contém dados pessoais). */
export const notificationFingerprint = (rawBody: string) => createHash('sha256').update(rawBody).digest('hex').slice(0, 16);
