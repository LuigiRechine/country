// Registro de erros inesperados (ADR-013): uma linha JSON no log do servidor e, se ALERT_EMAIL
// estiver configurado, um e-mail curto. Nunca inclui mensagem de erro bruta, corpo, cabeçalhos
// ou dados do cliente: mensagens do banco e de bibliotecas podem trazer valores enviados.
import { env } from '@/lib/env';
import { getEmailSender } from '@/lib/notifications';

const ALERT_INTERVAL_MS = 30 * 60_000;
const lastAlert = new Map<string, number>();

interface SafeError { name: string; code?: string; digest?: string; at?: string }

export function describeError(error: unknown): SafeError {
  if (typeof error !== 'object' || error === null) return { name: typeof error };
  const e = error as { name?: unknown; code?: unknown; digest?: unknown; stack?: unknown };
  const short = (v: unknown) => (typeof v === 'string' && /^[\w.;:-]{1,120}$/.test(v) ? v : undefined);
  // Só o local no código (arquivo:linha), nunca a primeira linha da pilha, que repete a mensagem.
  const frame = typeof e.stack === 'string' ? e.stack.split('\n').find((l) => /^\s+at /.test(l) && !l.includes('node:')) : undefined;
  return { name: short(e.name) ?? 'Error', code: short(e.code), digest: short(e.digest), at: frame?.trim().slice(0, 200) };
}

export async function reportError(scope: string, error: unknown): Promise<void> {
  const safe = describeError(error);
  console.error(JSON.stringify({ level: 'error', scope, ...safe }));
  // Em desenvolvimento o erro completo ajuda; em produção ele poderia conter dados pessoais.
  if (process.env.NODE_ENV === 'development') console.error(error);

  try {
    const to = env().ALERT_EMAIL;
    const sender = getEmailSender();
    if (!to || !sender.configured) return;
    // O mesmo erro avisa no máximo a cada 30 minutos (por processo).
    const key = `${safe.name}|${safe.code ?? ''}|${safe.at ?? scope}`;
    const now = Date.now();
    if (now - (lastAlert.get(key) ?? 0) < ALERT_INTERVAL_MS) return;
    if (lastAlert.size > 500) lastAlert.clear();
    lastAlert.set(key, now);
    const text = [`Local: ${scope}`, ...Object.entries(safe).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`), '', 'Os detalhes estão nos logs do servidor.'].join('\n');
    await sender.send({
      to, subject: `[site] Erro: ${safe.name}`.slice(0, 150), text,
      html: `<pre>${text.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</pre>`,
      idempotencyKey: `alert/${key}/${Math.floor(now / ALERT_INTERVAL_MS)}`.slice(0, 250),
    });
  } catch { /* o alerta nunca pode causar outro erro */ }
}
