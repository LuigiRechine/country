'use client';

import { useActionState } from 'react';
import { resetPasswordAction } from '@/app/actions/password-reset';
import Field from '@/components/auth/Field';
import type { FormState } from '@/lib/forms';

export default function ResetPasswordForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(resetPasswordAction, {});
  const err = state.fieldErrors ?? {};
  if (state.ok) return <p className="form-message form-message--ok" role="status">{state.message}</p>;
  return (
    <form action={action} className="auth-form" noValidate>
      <input type="hidden" name="token" value={token} />
      {state.error && <p className="form-message form-message--error" role="alert">{state.error}</p>}
      <Field id="newPassword" label="Nova senha" error={err.newPassword}>
        <input id="newPassword" name="newPassword" type="password" placeholder="Mínimo de 10 caracteres" autoComplete="new-password" minLength={10} required />
      </Field>
      <Field id="confirmPassword" label="Confirmar nova senha" error={err.confirmPassword}>
        <input id="confirmPassword" name="confirmPassword" type="password" placeholder="Repita a senha" autoComplete="new-password" required />
      </Field>
      <button type="submit" className="auth-btn" disabled={pending}>{pending ? 'Salvando...' : 'Salvar nova senha'}</button>
    </form>
  );
}
