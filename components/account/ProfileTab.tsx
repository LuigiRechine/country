'use client';

import { useActionState } from 'react';
import { changePasswordAction, updateProfileAction } from '@/app/actions/account';
import { logoutAction } from '@/app/actions/auth';
import Field from '@/components/auth/Field';
import WhatsAppOptInField from '@/components/account/WhatsAppOptInField';
import { formatPhone } from '@/lib/format';
import type { FormState } from '@/lib/forms';

interface Props { user: { name: string; email: string; phone: string | null; whatsappOptIn: boolean }; whatsappNotices: boolean }

export default function ProfileTab({ user, whatsappNotices }: Props) {
  const [profile, profileAction, profilePending] = useActionState<FormState, FormData>(updateProfileAction, {});
  const [pwd, pwdAction, pwdPending] = useActionState<FormState, FormData>(changePasswordAction, {});
  const pe = profile.fieldErrors ?? {};
  const we = pwd.fieldErrors ?? {};

  return (
    <div className="account-tab-content">
      <h2>Informações Pessoais</h2>
      <form action={profileAction} className="auth-form" noValidate>
        {profile.ok && <p className="form-message form-message--ok" role="status">{profile.message}</p>}
        <Field id="name" label="Nome" error={pe.name}>
          <input id="name" name="name" autoComplete="name" required defaultValue={profile.values?.name ?? user.name} />
        </Field>
        <Field id="email" label="Email">
          <input id="email" value={user.email} readOnly disabled />
        </Field>
        <Field id="phone" label="Telefone" error={pe.phone}>
          <input id="phone" name="phone" type="tel" autoComplete="tel" defaultValue={profile.values?.phone ?? formatPhone(user.phone)} />
        </Field>
        {whatsappNotices && <WhatsAppOptInField id="whatsappOptIn" defaultChecked={user.whatsappOptIn} />}
        <button type="submit" className="edit-btn" disabled={profilePending}>{profilePending ? 'Salvando...' : 'Salvar alterações'}</button>
      </form>

      <h2 className="account-subheading">Alterar senha</h2>
      <form action={pwdAction} className="auth-form" noValidate>
        {pwd.ok && <p className="form-message form-message--ok" role="status">{pwd.message}</p>}
        {pwd.error && !we.currentPassword && <p className="form-message form-message--error" role="alert">{pwd.error}</p>}
        <Field id="currentPassword" label="Senha atual" error={we.currentPassword}>
          <input id="currentPassword" name="currentPassword" type="password" autoComplete="current-password" required />
        </Field>
        <Field id="newPassword" label="Nova senha" error={we.newPassword}>
          <input id="newPassword" name="newPassword" type="password" autoComplete="new-password" minLength={10} required />
        </Field>
        <Field id="confirmPassword" label="Confirmar nova senha" error={we.confirmPassword}>
          <input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" required />
        </Field>
        <button type="submit" className="edit-btn" disabled={pwdPending}>{pwdPending ? 'Alterando...' : 'Alterar senha'}</button>
      </form>

      <form action={logoutAction} className="logout-form">
        <button type="submit" className="ghost-btn">Sair da conta</button>
      </form>
    </div>
  );
}
