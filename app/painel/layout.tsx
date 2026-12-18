import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAdmin } from '@/lib/auth/dal';
import AdminNav from '@/components/admin/AdminNav';
import { STORE } from '@/config/store';
import '@/styles/admin.css';

export const metadata: Metadata = {
  title: { default: 'Painel da loja', template: `%s | Painel ${STORE.name}` },
  robots: { index: false, follow: false },
};

// Proteção de primeira camada. Cada página e cada Server Action do painel também chama
// requireAdmin(), porque o layout sozinho não protege as rotas internas nem as ações.
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  return (
    <div className="admin-shell">
      <a className="admin-skip" href="#conteudo">Pular para o conteúdo</a>
      <header className="admin-header">
        <div className="admin-header__inner">
          <Link href="/painel" className="admin-brand">
            {STORE.name} <span className="admin-brand__sub">Painel da loja</span>
          </Link>
          <AdminNav />
          <div className="admin-header__user">
            <span className="admin-header__name" title={admin.email}>{admin.name}</span>
            <Link href="/" className="admin-header__link">Ver a loja</Link>
          </div>
        </div>
      </header>
      <main id="conteudo" className="admin-main">{children}</main>
    </div>
  );
}
