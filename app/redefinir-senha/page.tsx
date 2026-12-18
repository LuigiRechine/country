import type { Metadata } from 'next';
import Link from 'next/link';
import AuthShell from '@/components/auth/AuthShell';
import ResetPasswordForm from '@/components/auth/ResetPasswordForm';
import { isResetTokenValid } from '@/lib/services/password-reset-service';

// O endereço contém o link secreto: não indexar nem repassar a outros sites.
export const metadata: Metadata = { title: 'Criar nova senha', robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default async function RedefinirSenhaPage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams;
  const value = typeof token === 'string' ? token : undefined;
  const valid = await isResetTokenValid(value);
  return (
    <AuthShell title="Criar nova senha" subtitle="Recuperação de senha">
      {valid && value
        ? <ResetPasswordForm token={value} />
        : <p className="form-message form-message--error" role="alert">Este link não vale mais: ele já foi usado ou o prazo terminou.</p>}
      <div className="auth-links">
        {!valid && <p><Link href="/esqueci-senha" className="auth-link">Pedir um novo link</Link></p>}
        <p><Link href="/login" className="auth-link">Ir para o login</Link></p>
      </div>
    </AuthShell>
  );
}
