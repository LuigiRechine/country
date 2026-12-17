import type { Metadata } from 'next';
import Link from 'next/link';
import AuthShell from '@/components/auth/AuthShell';
import { whatsappUrl } from '@/lib/whatsapp';

export const metadata: Metadata = { title: 'Esqueci minha senha' };

// A redefinição por e-mail exige um serviço de envio de e-mails, que ainda não existe no
// projeto. Por isso a página não oferece formulário: nada pode ser "enviado" de verdade.
export default function EsqueciSenhaPage() {
  return (
    <AuthShell title="Esqueci minha senha" subtitle="Recuperação de senha">
      <p className="form-message">
        A recuperação de senha por e-mail ainda não está disponível. Fale com a nossa equipe pelo WhatsApp para receber ajuda com o acesso à sua conta.
      </p>
      <div className="auth-links">
        <p><a href={whatsappUrl('Olá! Preciso de ajuda para recuperar o acesso à minha conta.')} target="_blank" rel="noopener noreferrer" className="auth-link">Falar pelo WhatsApp</a></p>
        <p><Link href="/login" className="auth-link">Voltar para o login</Link></p>
      </div>
    </AuthShell>
  );
}
