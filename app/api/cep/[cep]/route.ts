import { randomUUID } from 'node:crypto';
import { isAppError } from '@/lib/errors';
import { lookupCep } from '@/lib/cep/service';
import { lockedSeconds, registerFailure, throttleKey, CEP_BY_IP } from '@/lib/auth/throttle';

export const dynamic = 'force-dynamic';

const json = (body: unknown, status: number, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });

/**
 * GET /api/cep/[cep] — consulta de CEP feita pelo SERVIDOR (o navegador nunca chama o
 * serviço externo). Valida o formato, limita requisições por IP e devolve erros padronizados.
 * Uma falha aqui nunca impede o preenchimento manual do endereço.
 */
export async function GET(request: Request, context: { params: Promise<{ cep: string }> }) {
  const requestId = randomUUID();
  const { cep } = await context.params;

  // Limite por IP. Se o banco do limitador falhar, a consulta segue (a falha não bloqueia o cliente).
  try {
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown';
    const key = throttleKey('cep:ip', ip);
    const wait = await lockedSeconds(key);
    if (wait) {
      return json({ ok: false, error: { code: 'TOO_MANY_REQUESTS', message: 'Muitas consultas seguidas. Aguarde um instante.' }, meta: { requestId } }, 429, { 'Retry-After': String(wait) });
    }
    await registerFailure(key, CEP_BY_IP);
  } catch (error) {
    console.error(`[cep ${requestId}] limitador indisponível`, error);
  }

  try {
    const result = await lookupCep(cep);
    return json(
      { ok: true, data: { ...result.address, complete: result.complete, missing: result.missing }, meta: { requestId } },
      200,
      { 'Cache-Control': 'public, max-age=3600, s-maxage=86400' },
    );
  } catch (error) {
    if (isAppError(error)) {
      return json({ ok: false, error: { code: error.code, message: error.message }, meta: { requestId } }, error.status);
    }
    console.error(`[cep ${requestId}]`, error);
    return json({ ok: false, error: { code: 'INTERNAL_ERROR', message: 'Erro interno ao consultar o CEP.' }, meta: { requestId } }, 500);
  }
}
