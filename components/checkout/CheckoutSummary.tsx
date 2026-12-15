import { COMMERCE, type PaymentMethod } from '@/config/commerce';
import { formatBRL, toCents } from '@/lib/money';
import { orderTotals, productionTimeLabel } from '@/lib/pricing';
import { shippingLabel } from '@/lib/shipping';
import type { CartItem } from '@/types/cart';
import '@/styles/checkoutSummary.css';

interface CheckoutSummaryProps {
  cart: CartItem[];
  subtotalCents: number;
  paymentMethod: PaymentMethod;
  formId: string;
  sentUrl: string | null;
}

export default function CheckoutSummary({ cart, subtotalCents, paymentMethod, formId, sentUrl }: CheckoutSummaryProps) {
  const { discountCents, shipping, totalCents } = orderTotals(subtotalCents, paymentMethod);
  const production = productionTimeLabel();

  return (
    <div className="checkout-summary">
      <h2>Resumo do Pedido</h2>

      <div className="summary-items">
        {cart.map((item) => (
          <div key={item.id} className="summary-item">
            <span>{item.nome} ({item.quantidade}x)</span>
            <span>{formatBRL(toCents(item.preco) * item.quantidade)}</span>
          </div>
        ))}
      </div>

      <div className="summary-totals">
        <div className="total-line">
          <span>Subtotal</span>
          <span>{formatBRL(subtotalCents)}</span>
        </div>
        {discountCents > 0 && (
          <div className="total-line">
            <span>Desconto PIX ({COMMERCE.pixDiscountPercent}%)</span>
            <span>-{formatBRL(discountCents)}</span>
          </div>
        )}
        <div className="total-line">
          <span>Frete</span>
          <span>{shippingLabel(shipping)}</span>
        </div>
        <div className="total-line total-final">
          <span>{shipping.status === 'pending' ? 'Total sem frete' : 'Total'}</span>
          <span>{formatBRL(totalCents)}</span>
        </div>
      </div>

      {production && <p className="secure-info">{production}</p>}

      <button type="submit" form={formId} className="finalizar-btn">
        Enviar pedido pelo WhatsApp
      </button>

      <div className="secure-info" role="status">
        {sentUrl ? (
          <>
            Conclua o envio no WhatsApp. O pedido só vale após a confirmação da loja.{' '}
            <a href={sentUrl} target="_blank" rel="noopener noreferrer">Abrir WhatsApp novamente</a>
          </>
        ) : (
          'O pedido só vale após a confirmação da loja.'
        )}
      </div>
    </div>
  );
}
