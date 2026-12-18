import { prisma } from '@/lib/db/client';
import { isUniqueViolation } from '@/lib/db/errors';
import { AppError } from '@/lib/errors';
import { hashPassword, needsRehash, verifyAgainstDummy, verifyPassword } from '@/lib/auth/password';
import {
  LOGIN_BY_EMAIL, LOGIN_BY_IP, REGISTER_BY_IP,
  clearThrottle, lockedSeconds, registerFailure, throttleKey,
} from '@/lib/auth/throttle';
import { destroyOtherSessions } from '@/lib/auth/session-store';
import { registerSchema, loginSchema, changePasswordSchema } from '@/lib/validation/auth';
import type { z } from 'zod';

type RegisterInput = z.output<typeof registerSchema>;
type LoginInput = z.output<typeof loginSchema>;

const TOO_MANY = (seconds: number) =>
  new AppError('TOO_MANY_ATTEMPTS', `Muitas tentativas. Aguarde ${Math.ceil(seconds / 60)} minuto(s) e tente novamente.`, 429);

export async function registerUser(input: RegisterInput, ip = 'unknown') {
  const ipKey = throttleKey('register:ip', ip);
  const wait = await lockedSeconds(ipKey);
  if (wait) throw TOO_MANY(wait);
  await registerFailure(ipKey, REGISTER_BY_IP); // cada cadastro conta contra o limite do IP

  try {
    return await prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        phone: input.phone,
        ...(input.whatsappOptIn ? { whatsappOptIn: true, whatsappOptInAt: new Date() } : {}),
        passwordHash: await hashPassword(input.password),
      },
      select: { id: true, name: true, email: true },
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError('EMAIL_TAKEN', 'Este e-mail já está cadastrado. Tente entrar na sua conta.', 409);
    }
    throw error;
  }
}

/** Valida e-mail e senha. A mensagem de erro é sempre a mesma para não revelar quais contas existem. */
export async function authenticateUser(input: LoginInput, ip = 'unknown') {
  const emailKey = throttleKey('login:email', input.email);
  const ipKey = throttleKey('login:ip', ip);
  const wait = Math.max(await lockedSeconds(emailKey), await lockedSeconds(ipKey));
  if (wait) throw TOO_MANY(wait);

  const user = await prisma.user.findUnique({ where: { email: input.email } });
  const valid = user ? await verifyPassword(input.password, user.passwordHash) : (await verifyAgainstDummy(input.password), false);

  if (!user || !valid) {
    await registerFailure(emailKey, LOGIN_BY_EMAIL);
    await registerFailure(ipKey, LOGIN_BY_IP);
    throw new AppError('INVALID_CREDENTIALS', 'E-mail ou senha inválidos.', 401);
  }

  await clearThrottle(emailKey);
  if (needsRehash(user.passwordHash)) {
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(input.password) } });
  }
  return { id: user.id, name: user.name, email: user.email };
}

export async function changePassword(userId: string, input: z.output<typeof changePasswordSchema>, currentToken?: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (!(await verifyPassword(input.currentPassword, user.passwordHash))) {
    throw new AppError('INVALID_CREDENTIALS', 'A senha atual está incorreta.', 400, { currentPassword: 'A senha atual está incorreta.' });
  }
  await prisma.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(input.newPassword) } });
  // Troca de senha encerra as demais sessões (por exemplo, de um aparelho perdido).
  await destroyOtherSessions(userId, currentToken);
}
