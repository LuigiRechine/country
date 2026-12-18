import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import AuthShell from '@/components/auth/AuthShell';
import RegisterForm from '@/components/auth/RegisterForm';
import { whatsappNoticesEnabled } from '@/lib/notifications';
import { getCurrentUser, safeNext } from '@/lib/auth/dal';

export const metadata: Metadata = { title: 'Criar conta' };

export default async function CadastroPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  if (await getCurrentUser()) redirect(next);
  return (
    <AuthShell title="Criar Conta" subtitle="Cadastre-se para acompanhar seus pedidos">
      <RegisterForm next={next} whatsappNotices={whatsappNoticesEnabled()} />
    </AuthShell>
  );
}
