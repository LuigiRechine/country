'use client';

import { useActionState, useState } from 'react';
import Link from 'next/link';
import { Eye, EyeOff } from 'lucide-react';
import { loginAction } from '@/app/actions/auth';
import Field from '@/components/auth/Field';
import type { FormState } from '@/lib/forms';

export default function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(loginAction, {});
  const [showPassword, setShowPassword] = useState(false);

  return (
    <>
      <form action={action} className="auth-form" noValidate>
        <input type="hidden" name="next" value={next} />
        {state.error && <p className="form-message form-message--error" role="alert">{state.error}</p>}

        <Field id="email" label="Email" error={state.fieldErrors?.email}>
          <input id="email" name="email" type="email" placeholder="seu@email.com" autoComplete="email" required defaultValue={state.values?.email} />
        </Field>

        <Field id="password" label="Senha" error={state.fieldErrors?.password}>
          <div className="password-wrapper">
            <input id="password" name="password" type={showPassword ? 'text' : 'password'} placeholder="••••••••" autoComplete="current-password" required />
            <button type="button" className="toggle-password" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}>
              {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
            </button>
          </div>
        </Field>

        <button type="submit" className="auth-btn" disabled={pending}>{pending ? 'Entrando...' : 'Entrar'}</button>
      </form>

      <div className="auth-links">
        <p>
          Não tem conta?{' '}
          <Link href={`/cadastro${next !== '/minha-conta' ? `?next=${encodeURIComponent(next)}` : ''}`} className="auth-link">Cadastre-se</Link>
        </p>
        <p><Link href="/esqueci-senha" className="auth-link">Esqueci minha senha</Link></p>
      </div>
    </>
  );
}
