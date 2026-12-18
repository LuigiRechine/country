import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth/dal';
import { ALERT_EVENT_TYPES, adminOrderActions, getAdminOrder } from '@/lib/services/admin-order-service';
import { getErpAdapter } from '@/lib/erp';
import OrderAdminActions from '@/components/admin/OrderAdminActions';
import { ERP_STATUS_LABEL, ErpStatusBadge, OrderStatusBadge, PaymentStatusBadge } from '@/components/admin/StatusBadges';
import { Notice } from '@/components/ui/Notice';
import { formatBRL } from '@/lib/money';
import { formatCep, formatDateTime, formatPhone } from '@/lib/format';
import { PAYMENT_METHOD_LABEL } from '@/lib/order-status';

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  return { title: `Pedido ${(await params).code}` };
}

const PROVIDER_LABEL: Record<string, string> = { MERCADO_PAGO: 'Mercado Pago', MANUAL: 'Registro manual' };
const NOTICE_EVENT_LABEL: Record<string, string> = {
  ORDER_RECEIVED: 'Pedido recebido', PAYMENT_APPROVED: 'Pagamento aprovado', ORDER_EXPIRED: 'Prazo vencido',
  ORDER_CANCELLED: 'Cancelamento', ORDER_SHIPPED: 'Pedido enviado', STORE_ORDER_PAID: 'Venda paga (para a loja)',
};

function noticeStatusLabel(n: { status: string; lastError: string | null; sentAt: Date | null }) {
  if (n.status === 'SENT') return `enviado em ${n.sentAt ? formatDateTime(n.sentAt) : '—'}`;
  if (n.status === 'PENDING') return n.lastError ? `nova tentativa em breve (${n.lastError})` : 'na fila';
  if (n.status === 'FAILED') return `não enviado (${n.lastError ?? 'erro'})`;
  return n.lastError === 'NOT_CONFIGURED' ? 'não enviado: canal ainda não configurado' : 'não enviado: deixou de ser necessário';
}

const ALERTS = new Set<string>(ALERT_EVENT_TYPES);

function shippingText(o: { shippingStatus: string; shippingCents: number | null; shippingService: string | null; shippingDaysMax: number | null }) {
  if (o.shippingStatus === 'PENDING_QUOTE') return 'A calcular (combinar com o cliente)';
  const value = o.shippingStatus === 'FREE' ? 'Grátis' : formatBRL(o.shippingCents ?? 0);
  const service = o.shippingService ? ` · ${o.shippingService}` : '';
  const days = o.shippingDaysMax ? ` · até ${o.shippingDaysMax} ${o.shippingDaysMax === 1 ? 'dia' : 'dias'} após a postagem` : '';
  return `${value}${service}${days}`;
}

export default async function AdminOrderPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  await requireAdmin(`/painel/pedidos/${code}`);
  const order = await getAdminOrder(code);
  if (!order) notFound();

  const actions = adminOrderActions(order);
  const alerts = order.events.filter((e) => ALERTS.has(e.type));
  const erpConnected = getErpAdapter().info.mode !== 'not_connected';
  const approved = order.payments.find((p) => p.status === 'APPROVED');
  // O registro manual criado junto com o pedido deixa de importar quando há um pagamento aprovado.
  const payments = approved ? order.payments.filter((p) => !(p.provider === 'MANUAL' && p.status === 'PENDING')) : order.payments;
  const paidByCard = (approved?.method ?? order.paymentMethod) === 'CREDIT_CARD';

  return (
    <>
      <p className="admin-back"><Link href="/painel/pedidos">← Voltar aos pedidos</Link></p>
      <div className="admin-page-head admin-order-head">
        <div>
          <h1 className="admin-title">Pedido {order.code}</h1>
          <p className="admin-subtitle">Feito em {formatDateTime(order.createdAt)}{order.status === 'AWAITING_PAYMENT' && order.paymentDueAt ? ` · prazo para pagar: ${formatDateTime(order.paymentDueAt)}` : ''}</p>
        </div>
        <div className="admin-order-head__badges">
          <OrderStatusBadge status={order.status} />
          <PaymentStatusBadge status={order.paymentStatus} />
          <ErpStatusBadge status={order.erpStatus} />
        </div>
      </div>

      {alerts.length > 0 && (
        <Notice tone="danger" title="Este pedido tem alertas de pagamento">
          <ul className="admin-list">
            {alerts.map((e) => <li key={e.id}>{e.description} <span className="admin-table__muted">({formatDateTime(e.createdAt)})</span></li>)}
          </ul>
          <p>Confira no painel do Mercado Pago antes de validar ou enviar.</p>
        </Notice>
      )}

      <div className="admin-order-grid">
        <div className="admin-order-main">
          <section className="admin-panel" aria-labelledby="itens-titulo">
            <h2 id="itens-titulo" className="admin-panel__title">Itens</h2>
            <div className="admin-table-wrap">
              <table className="admin-table admin-table--compact">
                <thead>
                  <tr>
                    <th scope="col">Produto</th>
                    <th scope="col">SKU</th>
                    <th scope="col" className="num">Qtd.</th>
                    <th scope="col" className="num">Unitário</th>
                    <th scope="col" className="num">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((i) => (
                    <tr key={i.id}>
                      <td data-label="Produto">
                        <span className="admin-table__strong">{i.productName}</span>
                        <span className="admin-table__muted">
                          {i.brandName} · <i className="admin-swatch" style={{ backgroundColor: i.color }} aria-hidden="true" /> Cor {i.color} · Tam. {i.size}
                        </span>
                      </td>
                      <td data-label="SKU"><code>{i.sku}</code></td>
                      <td data-label="Qtd." className="num">{i.quantity}</td>
                      <td data-label="Unitário" className="num">{formatBRL(i.unitPriceCents)}</td>
                      <td data-label="Total" className="num">{formatBRL(i.totalCents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <dl className="admin-totals">
              <div><dt>Subtotal dos produtos</dt><dd>{formatBRL(order.subtotalCents)}</dd></div>
              {order.discountCents > 0 && <div><dt>Desconto{order.paymentMethod === 'PIX' ? ' PIX' : ''}</dt><dd>−{formatBRL(order.discountCents)}</dd></div>}
              <div><dt>Frete</dt><dd>{shippingText(order)}</dd></div>
              <div className="admin-totals__total"><dt>Total</dt><dd>{formatBRL(order.totalCents)}</dd></div>
            </dl>
          </section>

          <section className="admin-panel" aria-labelledby="pagamentos-titulo">
            <h2 id="pagamentos-titulo" className="admin-panel__title">Pagamento</h2>
            <p>
              {PAYMENT_METHOD_LABEL[approved?.method ?? order.paymentMethod]}
              {(approved?.installments ?? order.installments) && (approved?.installments ?? order.installments)! > 1 ? ` em ${approved?.installments ?? order.installments}x` : ''}
              {approved?.confirmedAt ? ` · aprovado em ${formatDateTime(approved.confirmedAt)}` : ''}
            </p>
            {payments.length > 0 && (
              <div className="admin-table-wrap">
                <table className="admin-table admin-table--compact">
                  <thead>
                    <tr><th scope="col">Origem</th><th scope="col">Forma</th><th scope="col">Situação</th><th scope="col" className="num">Valor</th><th scope="col">Identificador</th></tr>
                  </thead>
                  <tbody>
                    {payments.map((p) => (
                      <tr key={p.id}>
                        <td data-label="Origem">{PROVIDER_LABEL[p.provider] ?? p.provider}</td>
                        <td data-label="Forma">{PAYMENT_METHOD_LABEL[p.method]}{p.installments && p.installments > 1 ? ` (${p.installments}x)` : ''}</td>
                        <td data-label="Situação"><PaymentStatusBadge status={p.status} /></td>
                        <td data-label="Valor" className="num">{formatBRL(p.amountCents)}</td>
                        <td data-label="Identificador">{p.gatewayTransactionId ? <code>{p.gatewayTransactionId}</code> : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {paidByCard && <p className="admin-table__muted">Se o cliente pagou parcelado com acréscimo, o valor cobrado pelo Mercado Pago pode ser maior que o total do pedido.</p>}
          </section>

          <section className="admin-panel" aria-labelledby="historico-titulo">
            <h2 id="historico-titulo" className="admin-panel__title">Histórico</h2>
            <ol className="admin-timeline">
              {order.events.map((e) => (
                <li key={e.id} className={ALERTS.has(e.type) ? 'admin-timeline__alert' : undefined}>
                  <span>{e.description}</span>
                  <time dateTime={e.createdAt.toISOString()} className="admin-table__muted">{formatDateTime(e.createdAt)}</time>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="admin-order-side">
          <OrderAdminActions
            code={order.code}
            totalCents={order.totalCents}
            itemCount={order.items.reduce((t, i) => t + i.quantity, 0)}
            paid={order.paymentStatus === 'APPROVED'}
            erpConnected={erpConnected}
            {...actions}
          />

          <section className="admin-panel" aria-labelledby="cliente-titulo">
            <h2 id="cliente-titulo" className="admin-panel__title">Cliente</h2>
            <p className="admin-table__strong">{order.customerName}</p>
            <p><a href={`mailto:${order.customerEmail}`}>{order.customerEmail}</a></p>
            {order.customerPhone && <p>{formatPhone(order.customerPhone)}</p>}
          </section>

          <section className="admin-panel" aria-labelledby="avisos-titulo">
            <h2 id="avisos-titulo" className="admin-panel__title">Avisos enviados</h2>
            {order.notifications.length === 0 ? <p className="admin-table__muted">Nenhum aviso para este pedido.</p> : (
              <ul className="admin-list">
                {order.notifications.map((n) => (
                  <li key={n.id}>
                    {NOTICE_EVENT_LABEL[n.event] ?? n.event} ({n.channel === 'EMAIL' ? 'e-mail' : 'WhatsApp'}):{' '}
                    <span className="admin-table__muted">{noticeStatusLabel(n)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="admin-panel" aria-labelledby="entrega-titulo">
            <h2 id="entrega-titulo" className="admin-panel__title">Entrega</h2>
            <address className="admin-address">
              {order.shipRecipient}<br />
              {order.shipStreet}, {order.shipNumber}{order.shipComplement ? ` – ${order.shipComplement}` : ''}<br />
              {order.shipDistrict} · {order.shipCity}/{order.shipState}<br />
              CEP {formatCep(order.shipCep)}
            </address>
          </section>

          <section className="admin-panel" aria-labelledby="sistema-titulo">
            <h2 id="sistema-titulo" className="admin-panel__title">Sistema da loja</h2>
            <dl className="admin-dl">
              <div><dt>Situação</dt><dd>{ERP_STATUS_LABEL[order.erpStatus]}</dd></div>
              {order.erpOrderId && <div><dt>Código no sistema</dt><dd><code>{order.erpOrderId}</code></dd></div>}
              {order.erpAttempts > 0 && <div><dt>Tentativas</dt><dd>{order.erpAttempts}</dd></div>}
              {order.erpLastError && <div><dt>Último erro</dt><dd>{order.erpLastError}</dd></div>}
            </dl>
            {!erpConnected && <p className="admin-table__muted">O site ainda não está conectado ao sistema da loja.</p>}
          </section>
        </aside>
      </div>
    </>
  );
}
