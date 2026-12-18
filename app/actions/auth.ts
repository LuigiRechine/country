'use server';

import { redirect } from 'next/navigation';
import { isAppError } from '@/lib/errors';
import { formToObject, withoutSecrets, type FormState } from '@/lib/forms';
import { fieldErrors } from '@/lib/validation/common';
import { loginSchema, readWhatsAppOptIn, registerSchema } from '@/lib/validation/auth';
import { authenticateUser, registerUser } from '@/lib/services/auth-service';
import { createSession, destroySession } from '@/lib/auth/session-store';
import { clearSessionCookie, readSessionToken, setSessionCookie } from '@/lib/auth/cookies';
import { clientIp } from '@/lib/auth/request';
import { safeNext } from '@/lib/auth/dal';

async function startSession(userId: string) {
  const { token, expiresAt } = await createSession(userId);
  await setSessionCookie(token, expiresAt);
}

export async function registerAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formToObject(formData);
  const parsed = registerSchema.safeParse({ ...raw, whatsappOptIn: readWhatsAppOptIn(raw) });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values: withoutSecrets(raw) };

  let userId: string;
  try {
    userId = (await registerUser(parsed.data, await clientIp())).id;
  } catch (error) {
    if (isAppError(error)) return { error: error.message, values: withoutSecrets(raw) };
    throw error;
  }
  await startSession(userId);
  redirect(safeNext(raw.next));
}

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formToObject(formData);
  const parsed = loginSchema.safeParse(raw);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values: withoutSecrets(raw) };

  let userId: string;
  try {
    userId = (await authenticateUser(parsed.data, await clientIp())).id;
  } catch (error) {
    if (isAppError(error)) return { error: error.message, values: withoutSecrets(raw) };
    throw error;
  }
  await startSession(userId);
  redirect(safeNext(raw.next));
}

export async function logoutAction() {
  const token = await readSessionToken();
  if (token) await destroySession(token);
  await clearSessionCookie();
  redirect('/');
}
