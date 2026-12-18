'use client';

import { useActionState } from 'react';
import { requestPasswordResetAction } from '@/app/actions/password-reset';
import Field from '@/components/auth/Field';
import type { FormState } from '@/lib/forms';

export default function ForgotPasswordForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(requestPasswordResetAction, {});
  if (state.ok) return <p className="form-message form-message--ok" role="status">{state.message}</p>;
  return (
    <form action={action} className="auth-form" noValidate>
      {state.error && <p className="form-message form-message--error" role="alert">{state.error}</p>}
      <Field id="email" label="Email da sua conta" error={state.fieldErrors?.email}>
        <input id="email" name="email" type="email" placeholder="seu@email.com" autoComplete="email" required defaultValue={state.values?.email} />
      </Field>
      <button type="submit" className="auth-btn" disabled={pending}>{pending ? 'Enviando...' : 'Receber link por e-mail'}</button>
    </form>
  );
}
