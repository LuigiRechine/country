import { createHash } from 'node:crypto';
import { prisma } from '@/lib/db/client';

export interface ThrottleRule {
  /** Falhas permitidas dentro da janela. */
  max: number;
  windowMs: number;
  lockMs: number;
}

export const LOGIN_BY_EMAIL: ThrottleRule = { max: 5, windowMs: 15 * 60_000, lockMs: 15 * 60_000 };
export const LOGIN_BY_IP: ThrottleRule = { max: 30, windowMs: 15 * 60_000, lockMs: 15 * 60_000 };
export const REGISTER_BY_IP: ThrottleRule = { max: 10, windowMs: 60 * 60_000, lockMs: 60 * 60_000 };
/** Pedidos de redefinição de senha (evita encher a caixa de alguém). */
export const RESET_BY_EMAIL: ThrottleRule = { max: 3, windowMs: 60 * 60_000, lockMs: 60 * 60_000 };
export const RESET_BY_IP: ThrottleRule = { max: 10, windowMs: 60 * 60_000, lockMs: 60 * 60_000 };
/** Consultas de CEP por IP (o serviço externo pode bloquear uso massivo). */
export const CEP_BY_IP: ThrottleRule = { max: 60, windowMs: 10 * 60_000, lockMs: 5 * 60_000 };

/** Chave anonimizada: o banco nunca guarda e-mail ou IP em texto claro. */
export const throttleKey = (scope: string, value: string) =>
  createHash('sha256').update(`${scope}:${value.toLowerCase()}`).digest('hex');

/** Segundos até liberar, ou 0 se a chave não está bloqueada. */
export async function lockedSeconds(key: string): Promise<number> {
  const row = await prisma.authThrottle.findUnique({ where: { key } });
  if (!row?.lockedUntil) return 0;
  const left = Math.ceil((row.lockedUntil.getTime() - Date.now()) / 1000);
  return left > 0 ? left : 0;
}

/** Registra uma tentativa que conta contra o limite (falha de login, cadastro etc.). */
export async function registerFailure(key: string, rule: ThrottleRule) {
  const now = new Date();
  const row = await prisma.authThrottle.findUnique({ where: { key } });
  const expired = !row || now.getTime() - row.windowStart.getTime() > rule.windowMs;
  const count = expired ? 1 : row.count + 1;
  const lockedUntil = count >= rule.max ? new Date(now.getTime() + rule.lockMs) : null;
  await prisma.authThrottle.upsert({
    where: { key },
    create: { key, count, windowStart: now, lockedUntil },
    update: expired ? { count, windowStart: now, lockedUntil } : { count, lockedUntil },
  });
}

export async function clearThrottle(key: string) {
  await prisma.authThrottle.deleteMany({ where: { key } });
}
