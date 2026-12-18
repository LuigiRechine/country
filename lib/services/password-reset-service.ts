// Redefinição de senha por e-mail (ADR-012, substitui a ADR-004).
import { randomBytes } from 'node:crypto';
import { prisma } from '@/lib/db/client';
import { AppError } from '@/lib/errors';
import { hashPassword } from '@/lib/auth/password';
import { hashToken } from '@/lib/auth/session-store';
import { clearThrottle, lockedSeconds, registerFailure, RESET_BY_EMAIL, RESET_BY_IP, throttleKey } from '@/lib/auth/throttle';
import { getEmailSender } from '@/lib/notifications';
import { passwordChangedEmail, passwordResetEmail } from '@/lib/notifications/templates';
import { absoluteUrl } from '@/lib/site';

export const RESET_TTL_MINUTES = 60;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

/** Conta o pedido contra os limites. Vale igual para e-mails com e sem conta. */
export async function registerResetRequest(email: string, ip: string) {
  const ipKey = throttleKey('reset:ip', ip);
  const emailKey = throttleKey('reset:email', email);
  const wait = Math.max(await lockedSeconds(ipKey), await lockedSeconds(emailKey));
  if (wait) throw new AppError('TOO_MANY_ATTEMPTS', `Muitas tentativas. Aguarde ${Math.ceil(wait / 60)} minuto(s) e tente novamente.`, 429);
  await registerFailure(ipKey, RESET_BY_IP);
  await registerFailure(emailKey, RESET_BY_EMAIL);
}

/**
 * Cria o link e envia, se a conta existir. Deve rodar DEPOIS de responder ao visitante: nem a
 * mensagem nem o tempo de resposta revelam se o e-mail tem conta. O link não é gravado.
 */
export async function sendPasswordReset(email: string): Promise<boolean> {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, name: true, email: true } });
  if (!user) return false;
  const token = randomBytes(32).toString('base64url');
  const created = await prisma.passwordResetToken.create({
    data: { userId: user.id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + RESET_TTL_MINUTES * 60_000) },
  });
  const result = await getEmailSender().send({
    to: user.email, ...passwordResetEmail(user.name, absoluteUrl(`/redefinir-senha?token=${token}`), RESET_TTL_MINUTES),
    idempotencyKey: `reset/${created.id}`,
  });
  if (!result.ok) console.warn(`[senha] e-mail de redefinição não enviado: ${result.code}`);
  return result.ok;
}

export async function isResetTokenValid(token: string | undefined): Promise<boolean> {
  if (!token || !TOKEN.test(token)) return false;
  return (await prisma.passwordResetToken.count({ where: { tokenHash: hashToken(token), usedAt: null, expiresAt: { gt: new Date() } } })) === 1;
}

/** Troca a senha com um link válido: uso único, encerra TODAS as sessões e os outros links. */
export async function resetPassword(token: string, newPassword: string) {
  const invalid = () => new AppError('RESET_LINK_INVALID', 'Este link não vale mais. Peça um novo.', 400);
  if (!(await isResetTokenValid(token))) throw invalid();
  const passwordHash = await hashPassword(newPassword);
  const user = await prisma.$transaction(async (tx) => {
    const tokenHash = hashToken(token);
    const used = await tx.passwordResetToken.updateMany({ where: { tokenHash, usedAt: null, expiresAt: { gt: new Date() } }, data: { usedAt: new Date() } });
    if (used.count !== 1) throw invalid();
    const { userId } = await tx.passwordResetToken.findUniqueOrThrow({ where: { tokenHash }, select: { userId: true } });
    await tx.passwordResetToken.deleteMany({ where: { userId, usedAt: null } });
    await tx.session.deleteMany({ where: { userId } });
    return tx.user.update({ where: { id: userId }, data: { passwordHash }, select: { id: true, name: true, email: true } });
  });
  await clearThrottle(throttleKey('login:email', user.email));
  return user;
}

export async function sendPasswordChangedNotice(user: { id: string; name: string; email: string }) {
  await getEmailSender().send({ to: user.email, ...passwordChangedEmail(user.name), idempotencyKey: `password-changed/${user.id}/${Date.now()}` });
}
