import type { Metadata } from 'next';
import Link from 'next/link';
import AuthShell from '@/components/auth/AuthShell';
import ForgotPasswordForm from '@/components/auth/ForgotPasswordForm';
import { emailEnabled } from '@/lib/notifications';
import { whatsappUrl } from '@/lib/whatsapp';

export const metadata: Metadata = { title: 'Esqueci minha senha' };
// Depende de o envio de e-mails estar configurado no servidor.
export const dynamic = 'force-dynamic';

export default function EsqueciSenhaPage() {
  return (
    <AuthShell title="Esqueci minha senha" subtitle="Recuperação de senha">
      {emailEnabled() ? <ForgotPasswordForm /> : (
        <p className="form-message">
          A recuperação de senha por e-mail ainda não está disponível. Fale com a nossa equipe pelo WhatsApp para receber ajuda com o acesso à sua conta.
        </p>
      )}
      <div className="auth-links">
        <p><a href={whatsappUrl('Olá! Preciso de ajuda para recuperar o acesso à minha conta.')} target="_blank" rel="noopener noreferrer" className="auth-link">Falar pelo WhatsApp</a></p>
        <p><Link href="/login" className="auth-link">Voltar para o login</Link></p>
      </div>
    </AuthShell>
  );
}
