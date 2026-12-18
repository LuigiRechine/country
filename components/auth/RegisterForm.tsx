'use client';

import { useActionState } from 'react';
import Link from 'next/link';
import { registerAction } from '@/app/actions/auth';
import Field from '@/components/auth/Field';
import WhatsAppOptInField from '@/components/account/WhatsAppOptInField';
import type { FormState } from '@/lib/forms';

export default function RegisterForm({ next, whatsappNotices }: { next: string; whatsappNotices: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(registerAction, {});
  const err = state.fieldErrors ?? {};
  const val = state.values ?? {};

  return (
    <>
      <form action={action} className="auth-form" noValidate>
        <input type="hidden" name="next" value={next} />
        {state.error && <p className="form-message form-message--error" role="alert">{state.error}</p>}

        <Field id="name" label="Nome completo" error={err.name}>
          <input id="name" name="name" type="text" placeholder="Seu nome" autoComplete="name" required defaultValue={val.name} />
        </Field>
        <Field id="email" label="Email" error={err.email}>
          <input id="email" name="email" type="email" placeholder="seu@email.com" autoComplete="email" required defaultValue={val.email} />
        </Field>
        <Field id="phone" label="Telefone/WhatsApp (opcional)" error={err.phone}>
          <input id="phone" name="phone" type="tel" placeholder="(11) 98765-4321" autoComplete="tel" defaultValue={val.phone} />
        </Field>
        {whatsappNotices && <WhatsAppOptInField id="whatsappOptIn" defaultChecked={val.whatsappOptIn === 'on'} />}
        <Field id="password" label="Senha" error={err.password}>
          <input id="password" name="password" type="password" placeholder="Mínimo de 10 caracteres" autoComplete="new-password" required minLength={10} />
        </Field>
        <Field id="confirmPassword" label="Confirmar senha" error={err.confirmPassword}>
          <input id="confirmPassword" name="confirmPassword" type="password" placeholder="Repita a senha" autoComplete="new-password" required />
        </Field>

        <button type="submit" className="auth-btn" disabled={pending}>{pending ? 'Criando conta...' : 'Cadastrar'}</button>
      </form>

      <div className="auth-links">
        <Link href={`/login${next !== '/minha-conta' ? `?next=${encodeURIComponent(next)}` : ''}`}>Já tem conta? Faça login</Link>
      </div>
    </>
  );
}
