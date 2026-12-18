import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAdmin } from '@/lib/auth/dal';
import {
  ADMIN_ORDER_VIEWS, countAdminOrderViews, isAdminOrderView, listAdminOrders, type AdminOrderView,
} from '@/lib/services/admin-order-service';
import { ErpStatusBadge, OrderStatusBadge, PaymentStatusBadge } from '@/components/admin/StatusBadges';
import { Badge } from '@/components/ui/Badge';
import { buttonClass } from '@/components/ui/Button';
import { formatBRL } from '@/lib/money';
import { formatDateTime } from '@/lib/format';
import { PAYMENT_METHOD_LABEL } from '@/lib/order-status';

export const metadata: Metadata = { title: 'Pedidos' };

type Search = { lista?: string; busca?: string; pagina?: string };

function href(view: AdminOrderView, search: string | undefined, page = 1) {
  const params = new URLSearchParams({ lista: view });
  if (search) params.set('busca', search);
  if (page > 1) params.set('pagina', String(page));
  return `/painel/pedidos?${params}`;
}

export default async function AdminOrdersPage({ searchParams }: { searchParams: Promise<Search> }) {
  await requireAdmin('/painel/pedidos');
  const sp = await searchParams;
  const view: AdminOrderView = isAdminOrderView(sp.lista) ? sp.lista : 'validar';
  const search = sp.busca?.trim().slice(0, 100) || undefined;
  const [counts, result] = await Promise.all([
    countAdminOrderViews(),
    listAdminOrders({ view, search, page: Number(sp.pagina) || 1 }),
  ]);

  return (
    <>
      <div className="admin-page-head">
        <h1 className="admin-title">Pedidos</h1>
      </div>

      <nav aria-label="Listas de pedidos" className="admin-tabs">
        {(Object.keys(ADMIN_ORDER_VIEWS) as AdminOrderView[]).map((v) => (
          <Link key={v} href={href(v, search)} className="admin-tab" aria-current={v === view ? 'page' : undefined}>
            {ADMIN_ORDER_VIEWS[v].label} <span className="admin-tab__count">{counts[v]}</span>
          </Link>
        ))}
      </nav>

      <form className="admin-search" role="search" action="/painel/pedidos">
        <input type="hidden" name="lista" value={view} />
        <label htmlFor="busca" className="admin-search__label">Buscar por código, nome ou e-mail</label>
        <div className="admin-search__row">
          <input id="busca" name="busca" type="search" defaultValue={search} maxLength={100} className="admin-input" placeholder="Ex.: EC-7K2M9QXA ou Maria" />
          <button type="submit" className={buttonClass('secondary')}>Buscar</button>
          {search && <Link href={href(view, undefined)} className={buttonClass('ghost')}>Limpar</Link>}
        </div>
      </form>

      <p className="admin-result-count" aria-live="polite">
        {result.total === 0 ? 'Nenhum pedido' : `${result.total} ${result.total === 1 ? 'pedido' : 'pedidos'}`} em “{ADMIN_ORDER_VIEWS[view].label}”{search ? ` para “${search}”` : ''}.
      </p>

      {result.items.length === 0 ? (
        <div className="admin-empty">
          <p className="admin-empty__title">{search ? 'Nada encontrado com essa busca.' : 'Nenhum pedido nesta lista.'}</p>
          <p>{view === 'validar' && !search ? 'Quando um pagamento for aprovado, o pedido aparece aqui para você validar.' : 'Tente outra lista ou outra busca.'}</p>
        </div>
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <caption className="sr-only">Pedidos em “{ADMIN_ORDER_VIEWS[view].label}”</caption>
            <thead>
              <tr>
                <th scope="col">Pedido</th>
                <th scope="col">Data</th>
                <th scope="col">Cliente</th>
                <th scope="col" className="num">Total</th>
                <th scope="col">Pagamento</th>
                <th scope="col">Situação</th>
                <th scope="col">Sistema da loja</th>
              </tr>
            </thead>
            <tbody>
              {result.items.map((o) => (
                <tr key={o.code}>
                  <td data-label="Pedido">
                    <Link href={`/painel/pedidos/${o.code}`} className="admin-table__code">{o.code}</Link>
                    {o._count.events > 0 && <> <Badge tone="danger">Alerta</Badge></>}
                  </td>
                  <td data-label="Data">{formatDateTime(o.createdAt)}</td>
                  <td data-label="Cliente">
                    <span className="admin-table__strong">{o.customerName}</span>
                    <span className="admin-table__muted">{o.customerEmail}</span>
                  </td>
                  <td data-label="Total" className="num">{formatBRL(o.totalCents)}</td>
                  <td data-label="Pagamento">
                    <PaymentStatusBadge status={o.paymentStatus} />
                    <span className="admin-table__muted">{PAYMENT_METHOD_LABEL[o.paymentMethod]}</span>
                  </td>
                  <td data-label="Situação"><OrderStatusBadge status={o.status} /></td>
                  <td data-label="Sistema da loja"><ErpStatusBadge status={o.erpStatus} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {result.pages > 1 && (
        <nav aria-label="Páginas" className="admin-pagination">
          {result.page > 1 ? <Link href={href(view, search, result.page - 1)} className={buttonClass('secondary', 'sm')}>Anterior</Link> : <span />}
          <span>Página {result.page} de {result.pages}</span>
          {result.page < result.pages ? <Link href={href(view, search, result.page + 1)} className={buttonClass('secondary', 'sm')}>Próxima</Link> : <span />}
        </nav>
      )}
    </>
  );
}
