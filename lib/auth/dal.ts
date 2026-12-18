// Camada de acesso a dados da sessão (Data Access Layer). TODA verificação de
// permissão deve passar por aqui, nunca confiar apenas no proxy (nem só no layout).
import { cache } from 'react';
import { notFound, redirect } from 'next/navigation';
import { readSessionToken } from '@/lib/auth/cookies';
import { findSessionUser, type SessionUser } from '@/lib/auth/session-store';

export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const token = await readSessionToken();
  return token ? findSessionUser(token) : null;
});

/** Aceita apenas caminhos internos (evita redirecionamento para sites externos). */
export function safeNext(path: string | null | undefined, fallback = '/minha-conta') {
  if (!path || path.length > 200) return fallback;
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\') || /[\r\n]/.test(path)) return fallback;
  return path;
}

export async function requireUser(returnTo = '/minha-conta'): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(safeNext(returnTo))}`);
  return user;
}

export const isAdmin = (user: Pick<SessionUser, 'role'> | null | undefined) => user?.role === 'ADMIN';

/**
 * Painel da loja: exige sessão (senão, login) e papel ADMIN. Quem não é administrador recebe
 * "página não encontrada", para o painel não revelar que existe. Chame em TODA página e
 * Server Action do painel; a verificação do layout sozinha não protege as ações.
 */
export async function requireAdmin(returnTo = '/painel'): Promise<SessionUser> {
  const user = await requireUser(returnTo);
  if (!isAdmin(user)) notFound();
  return user;
}
