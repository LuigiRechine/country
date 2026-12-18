import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { ZodError } from 'zod';
import { AppError, isAppError } from '@/lib/errors';
import { env } from '@/lib/env';
import { reportError } from '@/lib/monitoring';
import { getErpAdapter } from '@/lib/erp';
import type { ErpErrorCode } from '@/lib/erp/contracts';

export type AuthKind = 'internal' | 'erp-inbound' | 'cron';

interface Meta { requestId: string; adapter?: { name: string; mode: string } }

const meta = (requestId: string): Meta => {
  try { return { requestId, adapter: getErpAdapter().info }; } catch { return { requestId }; }
};

export const ok = (data: unknown, requestId: string, status = 200) =>
  Response.json({ ok: true, data, meta: meta(requestId) }, { status, headers: { 'Cache-Control': 'no-store' } });

export const fail = (status: number, code: string, message: string, requestId: string, details?: unknown) =>
  Response.json({ ok: false, error: { code, message, ...(details === undefined ? {} : { details }) }, meta: meta(requestId) }, { status, headers: { 'Cache-Control': 'no-store' } });

const digest = (v: string) => createHash('sha256').update(v).digest();

function checkBearer(request: Request, expected: string | undefined, requestId: string) {
  if (!expected) return fail(503, 'INTEGRATION_NOT_CONFIGURED', 'O token desta integração não está configurado no servidor.', requestId);
  const header = request.headers.get('authorization') ?? '';
  const provided = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!provided || !timingSafeEqual(digest(provided), digest(expected))) {
    return fail(401, 'UNAUTHORIZED', 'Credenciais ausentes ou inválidas.', requestId);
  }
  return null;
}

/** Mapeia o código padronizado do adaptador para o status HTTP. */
export const ERP_HTTP: Record<ErpErrorCode, [number, string]> = {
  NOT_CONNECTED: [503, 'ERP_NOT_CONNECTED'],
  INVALID_REQUEST: [400, 'INVALID_REQUEST'],
  REJECTED: [422, 'ERP_REJECTED'],
  NOT_FOUND: [404, 'ERP_NOT_FOUND'],
  UNAVAILABLE: [502, 'ERP_UNAVAILABLE'],
  UNSUPPORTED: [501, 'ERP_UNSUPPORTED'],
  UNKNOWN: [502, 'ERP_ERROR'],
};

export type RouteContext<P> = { params: Promise<P> };
export type Handler<P> = (request: Request, c: { params: P; requestId: string }) => Promise<Response>;

/** Envolve uma rota: autenticação por token, formato único de resposta e tratamento de erros. */
export function route<P extends Record<string, string> = Record<string, never>>(auth: AuthKind, handler: Handler<P>) {
  return async (request: Request, context?: RouteContext<P>): Promise<Response> => {
    const requestId = randomUUID();
    try {
      const e = env();
      const denied = checkBearer(request, { internal: e.INTERNAL_API_TOKEN, 'erp-inbound': e.ERP_INBOUND_TOKEN, cron: e.CRON_SECRET }[auth], requestId);
      if (denied) return denied;
      return await handler(request, { params: (await context?.params) as P, requestId });
    } catch (error) {
      if (error instanceof ZodError) {
        return fail(400, 'INVALID_REQUEST', 'Dados inválidos.', requestId, error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })));
      }
      if (isAppError(error)) return fail(error.status, error.code, error.message, requestId, error.details);
      if (error instanceof SyntaxError) return fail(400, 'INVALID_JSON', 'O corpo da requisição não é um JSON válido.', requestId);
      await reportError(`api ${requestId}`, error);
      return fail(500, 'INTERNAL_ERROR', 'Erro interno.', requestId);
    }
  };
}

export async function readJson(request: Request): Promise<unknown> {
  const text = await request.text();
  if (text.length > 1_000_000) throw new AppError('PAYLOAD_TOO_LARGE', 'Corpo da requisição muito grande.', 413);
  return JSON.parse(text);
}
