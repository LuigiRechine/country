import type { EmailMessage, EmailSender, SendResult } from '@/lib/notifications/channels';

// Resend: POST https://api.resend.com/emails (documentação oficial conferida em 2026-12-18).
// `Idempotency-Key` vale por 24 h; resposta de sucesso { id }.

interface Options { apiKey: string; from: string; fetchImpl?: typeof fetch; timeoutMs?: number }

export class ResendEmailSender implements EmailSender {
  readonly configured = true;
  constructor(private readonly options: Options) {}

  async send(message: EmailMessage): Promise<SendResult> {
    const { apiKey, from, fetchImpl = fetch, timeoutMs = 10_000 } = this.options;
    let response: Response;
    try {
      response = await fetchImpl('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': message.idempotencyKey },
        body: JSON.stringify({
          from, to: [message.to], subject: message.subject, html: message.html, text: message.text,
          ...(message.replyTo ? { reply_to: message.replyTo } : {}),
        }),
        signal: AbortSignal.timeout(timeoutMs), redirect: 'error', cache: 'no-store',
      });
    } catch {
      return { ok: false, code: 'NETWORK', retryable: true }; // a chave de idempotência evita duplicar
    }
    const body = (await response.json().catch(() => null)) as { id?: unknown; name?: unknown } | null;
    if (response.ok) return { ok: true, messageId: typeof body?.id === 'string' ? body.id.slice(0, 200) : null };
    const name = typeof body?.name === 'string' && /^[a-z_]{1,60}$/.test(body.name) ? `_${body.name}` : '';
    const retryable = response.status === 429 || response.status >= 500 || (response.status === 409 && !name.includes('invalid'));
    return { ok: false, code: `HTTP_${response.status}${name}`, retryable };
  }
}
