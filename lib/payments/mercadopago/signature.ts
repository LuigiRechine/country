import { createHmac, timingSafeEqual } from 'node:crypto';

// Validação da origem das notificações (header `x-signature: ts=...,v1=...`).
// Mesmo algoritmo do validador oficial do SDK Node do Mercado Pago
// (github.com/mercadopago/sdk-nodejs, src/utils/webhook/index.ts):
//   manifesto = "id:<data.id>;request-id:<x-request-id>;ts:<ts>;"  (partes ausentes são omitidas)
//   v1        = HMAC-SHA256(manifesto, assinatura secreta) em hexadecimal
// O `ts` NÃO é usado para recusar notificações antigas: o gateway reenvia notificações
// pendentes por horas, e reprocessar uma notificação é inofensivo, porque o estado é sempre
// consultado na API (a notificação em si não altera nada).

export type SignatureCheck =
  | { valid: true }
  | { valid: false; reason: 'MISSING_SIGNATURE' | 'MALFORMED_SIGNATURE' | 'SIGNATURE_MISMATCH' };

export function buildManifest(dataId: string | null, requestId: string | null, ts: string) {
  const parts: string[] = [];
  if (dataId) parts.push(`id:${dataId}`);
  if (requestId) parts.push(`request-id:${requestId}`);
  parts.push(`ts:${ts}`);
  return `${parts.join(';')};`;
}

export function parseSignatureHeader(header: string) {
  let ts: string | null = null;
  let v1: string | null = null;
  for (const part of header.split(',')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    const key = part.slice(0, index).trim().toLowerCase();
    const value = part.slice(index + 1).trim();
    if (key === 'ts') ts = value;
    if (key === 'v1') v1 = value;
  }
  return { ts, v1 };
}

export function verifyWebhookSignature(params: {
  signatureHeader: string | null;
  requestId: string | null;
  dataId: string | null;
  secret: string;
}): SignatureCheck {
  if (!params.signatureHeader) return { valid: false, reason: 'MISSING_SIGNATURE' };
  const { ts, v1 } = parseSignatureHeader(params.signatureHeader);
  if (!ts || !/^\d{1,20}$/.test(ts) || !v1 || !/^[a-f0-9]{64}$/i.test(v1)) return { valid: false, reason: 'MALFORMED_SIGNATURE' };

  // A documentação manda usar o `data.id` em MINÚSCULAS quando ele é alfanumérico (os ids da API
  // de Orders, ex.: "ORD01…", chegam em maiúsculas). Aceita também a forma exata, como no SDK.
  const id = params.dataId?.trim() || null;
  const candidates = [...new Set([id?.toLowerCase() ?? null, id])];
  const received = Buffer.from(v1.toLowerCase(), 'utf8');
  const matches = candidates.some((candidate) => {
    const expected = Buffer.from(
      createHmac('sha256', params.secret).update(buildManifest(candidate, params.requestId?.trim() || null, ts)).digest('hex'),
      'utf8',
    );
    return expected.length === received.length && timingSafeEqual(expected, received);
  });
  if (!matches) return { valid: false, reason: 'SIGNATURE_MISMATCH' };
  return { valid: true };
}
