import { createHash, randomBytes } from 'node:crypto';
import { prisma } from '@/lib/db/client';
import { SESSION_TTL_MS } from '@/lib/auth/constants';

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

export const hashToken = sha256;

/** Cria uma sessão no banco. Só o hash do token é gravado; o token vai apenas para o cookie. */
export async function createSession(userId: string) {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await prisma.session.create({ data: { userId, tokenHash: sha256(token), expiresAt } });
  // Limpeza oportunista de sessões vencidas deste usuário.
  await prisma.session.deleteMany({ where: { userId, expiresAt: { lt: new Date() } } });
  return { token, expiresAt };
}

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  whatsappOptIn: boolean;
  role: 'CUSTOMER' | 'ADMIN';
}

export async function findSessionUser(token: string): Promise<SessionUser | null> {
  const session = await prisma.session.findUnique({
    where: { tokenHash: sha256(token) },
    select: { id: true, expiresAt: true, user: { select: { id: true, name: true, email: true, phone: true, whatsappOptIn: true, role: true } } },
  });
  if (!session) return null;
  if (session.expiresAt.getTime() <= Date.now()) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => undefined);
    return null;
  }
  return session.user;
}

export async function destroySession(token: string) {
  await prisma.session.deleteMany({ where: { tokenHash: sha256(token) } });
}

/** Encerra todas as sessões do usuário, exceto (opcionalmente) a atual. */
export async function destroyOtherSessions(userId: string, keepToken?: string) {
  await prisma.session.deleteMany({
    where: { userId, ...(keepToken ? { tokenHash: { not: sha256(keepToken) } } : {}) },
  });
}
