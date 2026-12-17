// Camada de acesso a dados da sessão (Data Access Layer). TODA verificação de
// permissão deve passar por aqui, nunca confiar apenas no proxy.
import { cache } from 'react';
import { redirect } from 'next/navigation';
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
