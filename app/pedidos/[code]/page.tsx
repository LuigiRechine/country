import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import WhatsAppButton from '@/components/layout/WhatsAppButton';
import { requireUser } from '@/lib/auth/dal';
import { findOrderForUser } from '@/lib/services/order-service';
import { formatBRL } from '@/lib/money';
import { formatCep, formatDateTime } from '@/lib/format';
import { ORDER_STATUS_LABEL, PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL } from '@/lib/order-status';
import { orderWhatsappUrl } from '@/lib/order-whatsapp';
import { SHIPPING_PENDING_NOTICE } from '@/lib/shipping';
import { buildPaymentPanel } from '@/lib/services/online-payment-service';
import { paymentPublicKey } from '@/lib/payments';
import { maintainAfterResponse } from '@/lib/services/maintenance-service';
import OrderPayment from '@/components/payment/OrderPayment';
import '@/styles/orderPage.css';

export const metadata: Metadata = { title: 'Pedido' };

// Eventos internos de integração não são mostrados ao cliente.
// ADMIN_* e ORDER_VALIDATED registram quem agiu no painel: informação interna da loja.
const HIDDEN_EVENTS = new Set(['ERP_ACCEPTED', 'ERP_UPDATE_SENT', 'PAYMENT_DIVERGENCE', 'PAYMENT_CHARGEBACK', 'PAYMENT_ON_CANCELLED_ORDER', 'ORDER_VALIDATED', 'ADMIN_ORDER_CANCELLED']);

export default async function OrderPage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ novo?: string }> }) {
  const { code } = await params;
  const user = await requireUser(`/pedidos/${code}`);
  const order = await findOrderForUser(user.id, code);
  if (!order) notFound();
  const justCreated = (await searchParams).novo === '1';
  const expired = order.status === 'AWAITING_PAYMENT' && order.paymentDueAt !== null && order.paymentDueAt <= new Date();
  // Prazo vencido: o cancelamento é feito logo depois desta resposta (e pela rotina automática).
  if (expired) maintainAfterResponse();
  const awaiting = order.status === 'AWAITING_PAYMENT' && order.paymentStatus !== 'APPROVED';
  const shippingPending = order.shippingStatus === 'PENDING_QUOTE';
  const panel = buildPaymentPanel(order);
  const payOnline = panel.eligible || (panel.reason === 'ALREADY_PAID' && panel.attempt !== null);
  const shippingValue = order.shippingStatus === 'FREE' ? 'Grátis' : order.shippingStatus === 'PAID' ? formatBRL(order.shippingCents ?? 0) : 'A calcular';
  const shippingText = order.shippingService && order.shippingStatus !== 'PENDING_QUOTE' ? `${shippingValue} (${order.shippingService})` : shippingValue;
  const shippingDays = order.shippingDaysMax ? `Prazo dos Correios: até ${order.shippingDaysMax} ${order.shippingDaysMax === 1 ? 'dia' : 'dias'} após a postagem.` : null;

  return (
    <>
      <Navbar />
      <main className="order-page">
        <div className="order-page-container">
          <p><Link href="/minha-conta?aba=pedidos" className="auth-link">← Meus pedidos</Link></p>
          <h1>Pedido {order.code}</h1>
          <p className="order-meta">Registrado em {formatDateTime(order.createdAt)}</p>

          {justCreated && awaiting && (
            <p className="order-banner" role="status">
              Pedido registrado! Ele ainda <strong>não está pago</strong>. {panel.eligible && order.paymentDueAt ? `Conclua o pagamento abaixo até ${formatDateTime(order.paymentDueAt)}.` : panel.eligible ? 'Conclua o pagamento logo abaixo.' : 'Combine o pagamento com a loja pelo WhatsApp informando o código do pedido.'}
            </p>
          )}

          {!justCreated && panel.eligible && order.paymentDueAt && (
            <p className="order-banner" role="note">Pague até <strong>{formatDateTime(order.paymentDueAt)}</strong>. Depois disso, o pedido é cancelado automaticamente.</p>
          )}

          {expired && (
            <p className="order-banner" role="note">
              <strong>O prazo de pagamento terminou</strong> e este pedido será cancelado. Se você já pagou, fale conosco pelo WhatsApp. Se ainda quiser os produtos, <Link href="/produtos" className="auth-link">faça um novo pedido</Link>.
            </p>
          )}

          {shippingPending && order.status !== 'CANCELLED' && (
            <p className="order-banner order-banner--shipping" role="note">
              <strong>Frete a calcular.</strong> {SHIPPING_PENDING_NOTICE} O total abaixo não inclui o frete e ainda não é definitivo.
            </p>
          )}

          <div className="order-statuses">
            <div><span>Pedido</span><strong>{ORDER_STATUS_LABEL[order.status]}</strong></div>
            <div><span>Pagamento</span><strong>{PAYMENT_STATUS_LABEL[order.paymentStatus]}</strong></div>
            <div><span>Forma</span><strong>{PAYMENT_METHOD_LABEL[order.paymentMethod]}{order.installments && order.installments > 1 ? ` em ${order.installments}x` : ''}</strong></div>
          </div>

          {payOnline && <OrderPayment code={order.code} initialPanel={panel} publicKey={paymentPublicKey()} />}

          {awaiting && !panel.eligible && !expired && (
            <a className="order-cta" href={orderWhatsappUrl(order.code, formatBRL(order.totalCents), shippingPending)} target="_blank" rel="noopener noreferrer">
              Combinar pagamento pelo WhatsApp
            </a>
          )}

          <section className="order-section">
            <h2>Itens</h2>
            {order.items.map((i) => (
              <div key={i.id} className="order-line">
                <div>
                  <strong>{i.productName}</strong>
                  <p>{i.brandName} • Tam. {i.size} • {i.quantity}x {formatBRL(i.unitPriceCents)}</p>
                </div>
                <span>{formatBRL(i.totalCents)}</span>
              </div>
            ))}
          </section>

          <section className="order-section">
            <h2>Valores</h2>
            <div className="order-line"><span>Subtotal</span><span>{formatBRL(order.subtotalCents)}</span></div>
            {order.discountCents > 0 && <div className="order-line"><span>Desconto PIX</span><span>-{formatBRL(order.discountCents)}</span></div>}
            <div className="order-line"><span>Frete</span><span>{shippingText}</span></div>
            {shippingDays && <p className="order-payment-note">{shippingDays}</p>}
            <div className="order-line order-line--total">
              <span>{shippingPending ? 'Total parcial (sem frete)' : 'Total'}</span>
              <span>{formatBRL(order.totalCents)}</span>
            </div>
          </section>

          <section className="order-section">
            <h2>Entrega</h2>
            <p>{order.shipRecipient}</p>
            <p>{order.shipStreet}, {order.shipNumber}{order.shipComplement ? ` – ${order.shipComplement}` : ''}</p>
            <p>{order.shipDistrict}, {order.shipCity}/{order.shipState} • CEP {formatCep(order.shipCep)}</p>
          </section>

          <section className="order-section">
            <h2>Histórico</h2>
            {order.events.filter((e) => !HIDDEN_EVENTS.has(e.type)).map((e) => (
              <div key={e.id} className="order-line"><span>{e.description}</span><span className="order-date">{formatDateTime(e.createdAt)}</span></div>
            ))}
          </section>
        </div>
      </main>
      <Footer />
      <WhatsAppButton />
    </>
  );
}
