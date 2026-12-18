import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAdmin } from '@/lib/auth/dal';
import { STORE } from '@/config/store';
import { ADMIN_ORDER_VIEWS, countAdminOrderViews, type AdminOrderView } from '@/lib/services/admin-order-service';

// O modelo de título do layout só vale para as rotas filhas; aqui o título é escrito inteiro.
export const metadata: Metadata = { title: { absolute: `Resumo | Painel ${STORE.name}` } };

const CARDS: { view: AdminOrderView; hint: string; urgent?: boolean }[] = [
  { view: 'validar', hint: 'Pagos e esperando a sua conferência antes de ir para o sistema da loja.', urgent: true },
  { view: 'envio-pendente', hint: 'Validados, mas o envio ao sistema da loja ainda não foi concluído.', urgent: true },
  { view: 'alertas', hint: 'Divergência de valor, contestação ou pagamento em pedido cancelado.', urgent: true },
  { view: 'aguardando-pagamento', hint: 'Registrados pelo cliente e ainda sem pagamento aprovado.' },
  { view: 'em-preparacao', hint: 'Validados e em separação na loja.' },
];

export default async function AdminHomePage() {
  await requireAdmin();
  const counts = await countAdminOrderViews();
  return (
    <>
      <div className="admin-page-head">
        <h1 className="admin-title">Resumo</h1>
        <p className="admin-subtitle">O que precisa da sua atenção agora.</p>
      </div>
      <ul className="admin-cards">
        {CARDS.map(({ view, hint, urgent }) => {
          const count = counts[view];
          return (
            <li key={view}>
              <Link href={`/painel/pedidos?lista=${view}`} className={`admin-card${urgent && count > 0 ? ' admin-card--urgent' : ''}`}>
                <span className="admin-card__count">{count}</span>
                <span className="admin-card__label">{ADMIN_ORDER_VIEWS[view].label}</span>
                <span className="admin-card__hint">{hint}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
