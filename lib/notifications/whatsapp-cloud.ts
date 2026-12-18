import type { SendResult, WhatsAppSender, WhatsAppTemplateMessage } from '@/lib/notifications/channels';

// WhatsApp Cloud API (Meta): POST https://graph.facebook.com/{versão}/{id do número}/messages
// (documentação oficial conferida em 2026-12-18). Fora da janela de 24 h aberta pelo cliente, só
// MODELOS aprovados podem ser enviados; por isso todo aviso usa um modelo (docs/avisos.md).
// "Sucesso" significa que a Meta ACEITOU a mensagem, não que ela foi entregue.

/** Códigos que a documentação manda tentar de novo. */
const RETRYABLE_CODES = new Set([2, 4, 80007, 130429, 131000, 131016, 131056, 133004, 2494100]);

interface Options { accessToken: string; phoneNumberId: string; apiVersion: string; fetchImpl?: typeof fetch; timeoutMs?: number }

export class WhatsAppCloudSender implements WhatsAppSender {
  readonly configured = true;
  constructor(private readonly options: Options) {}

  async sendTemplate({ phone, template, params }: WhatsAppTemplateMessage): Promise<SendResult> {
    const { accessToken, phoneNumberId, apiVersion, fetchImpl = fetch, timeoutMs = 10_000 } = this.options;
    if (!/^\d{10,11}$/.test(phone)) return { ok: false, code: 'INVALID_PHONE', retryable: false };
    let response: Response;
    try {
      response = await fetchImpl(`https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: `+55${phone}`,
          type: 'template',
          template: {
            name: template,
            language: { code: 'pt_BR' },
            components: [{ type: 'body', parameters: params.map((text) => ({ type: 'text', text: text.replace(/\s+/g, ' ').trim() })) }],
          },
        }),
        signal: AbortSignal.timeout(timeoutMs), redirect: 'error', cache: 'no-store',
      });
    } catch {
      // Sem resposta, não dá para saber se foi enviada, e esta API não tem chave de idempotência:
      // é melhor perder um aviso (o e-mail cobre) do que mandar a mesma mensagem várias vezes.
      return { ok: false, code: 'NETWORK_UNKNOWN', retryable: false };
    }
    const body = (await response.json().catch(() => null)) as { messages?: { id?: unknown }[]; error?: { code?: unknown } } | null;
    if (response.ok) {
      const id = body?.messages?.[0]?.id;
      return { ok: true, messageId: typeof id === 'string' ? id.slice(0, 200) : null };
    }
    const code = typeof body?.error?.code === 'number' ? body.error.code : null;
    return { ok: false, code: code ? `META_${code}` : `HTTP_${response.status}`, retryable: code ? RETRYABLE_CODES.has(code) : response.status === 429 || response.status >= 500 };
  }
}
