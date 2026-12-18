'use server';

import { clientIp } from '@/lib/auth/request';
import { isAppError } from '@/lib/errors';
import { formToObject, type FormState } from '@/lib/forms';
import { emailEnabled } from '@/lib/notifications';
import { afterResponse } from '@/lib/services/maintenance-service';
import { registerResetRequest, resetPassword, sendPasswordChangedNotice, sendPasswordReset } from '@/lib/services/password-reset-service';
import { fieldErrors } from '@/lib/validation/common';
import { forgotPasswordSchema, resetPasswordSchema } from '@/lib/validation/auth';

export async function requestPasswordResetAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formToObject(formData);
  const parsed = forgotPasswordSchema.safeParse(raw);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values: { email: raw.email ?? '' } };
  if (!emailEnabled()) return { error: 'A recuperação por e-mail está indisponível agora. Fale com a nossa equipe pelo WhatsApp.' };
  try {
    await registerResetRequest(parsed.data.email, await clientIp());
  } catch (error) {
    if (isAppError(error)) return { error: error.message, values: { email: raw.email ?? '' } };
    throw error;
  }
  afterResponse('redefinição de senha', () => sendPasswordReset(parsed.data.email));
  return { ok: true, message: 'Se houver uma conta com esse e-mail, você vai receber em alguns minutos uma mensagem com o link para criar uma nova senha. Confira também a caixa de spam.' };
}

export async function resetPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = resetPasswordSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  try {
    const user = await resetPassword(parsed.data.token, parsed.data.newPassword);
    afterResponse('aviso de senha alterada', () => sendPasswordChangedNotice(user));
  } catch (error) {
    if (isAppError(error)) return { error: error.message };
    throw error;
  }
  return { ok: true, message: 'Senha alterada. Entre na sua conta com a nova senha.' };
}
