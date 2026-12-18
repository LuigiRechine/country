import { COMMERCE, FREE_SHIPPING_REGIONS_LABEL, type PaymentMethod, type ShippingServiceId } from '@/config/commerce';
import { formatBRL, toCents } from '@/lib/money';
import { installmentsLabel, orderTotals, productionTimeLabel } from '@/lib/pricing';
import { SHIPPING_PENDING_NOTICE, remainingForFreeShipping, shippingLabel, type ShippingQuote } from '@/lib/shipping';
import type { OrderQuote } from '@/lib/services/order-service';
import type { CartItem } from '@/types/cart';
import '@/styles/checkoutSummary.css';

interface CheckoutSummaryProps {
  cart: CartItem[];
  paymentMethod: PaymentMethod;
  /** Valores calculados pelo servidor. Enquanto não chegam, mostra uma estimativa local. */
  quote: OrderQuote | null;
  quoting: boolean;
  formId: string;
  pending: boolean;
  disabled: boolean;
  error: string | null;
  onlinePayment: boolean;
  /** Troca a modalidade de envio (PAC ou SEDEX); o servidor recalcula. */
  onShippingServiceChange: (id: ShippingServiceId) => void;
}

interface Line { key: string; name: string; color: string; size: string; quantity: number; totalCents: number }

export default function CheckoutSummary({ cart, paymentMethod, quote, quoting, formId, pending, disabled, error, onlinePayment, onShippingServiceChange }: CheckoutSummaryProps) {
  const localSubtotal = cart.reduce((t, i) => t + toCents(i.preco) * i.quantidade, 0);

  // Valores finais vêm do servidor; a estimativa local só preenche o intervalo de carregamento.
  const estimate = orderTotals(localSubtotal, paymentMethod);
  const shipping: ShippingQuote = quote ? quote.shipping.quote : estimate.shipping;
  const subtotalCents = quote ? quote.subtotalCents : localSubtotal;
  const discountCents = quote ? quote.discountCents : estimate.discountCents;
  const totalCents = quote ? quote.totalCents : estimate.totalCents;
  const lines: Line[] = quote
    ? quote.lines.map((l) => ({ key: `${l.variantId}`, name: l.name, color: l.color, size: l.size, quantity: l.quantity, totalCents: l.totalCents }))
    : cart.map((i) => ({ key: i.id, name: i.nome, color: i.cor, size: i.tamanho, quantity: i.quantidade, totalCents: toCents(i.preco) * i.quantidade }));
  const pricesChanged = Boolean(quote && quote.subtotalCents !== localSubtotal);
  const pendingShipping = shipping.status === 'pending';
  const missing = remainingForFreeShipping(subtotalCents);
  const production = productionTimeLabel();
  const shippingOptions = quote?.shipping.options ?? [];
  const chosenDays = quote?.shipping.estimatedDays ?? null;

  return (
    <div className="checkout-summary" aria-busy={quoting}>
      <h2>Resumo do Pedido</h2>

      {pricesChanged && <p className="checkout-notice" role="status">Alguns preços foram atualizados para os valores atuais da loja.</p>}

      <div className="summary-items">
        {lines.map((line) => (
          <div key={line.key} className="summary-item">
            <span className="summary-item-name">
              {line.name}
              <small>
                <i className="summary-swatch" style={{ backgroundColor: line.color }} aria-hidden="true" />
                Tam. {line.size} • {line.quantity}x
              </small>
            </span>
            <span>{formatBRL(line.totalCents)}</span>
          </div>
        ))}
      </div>

      <div className="summary-totals" data-testid="summary-totals">
        <div className="total-line"><span>Subtotal dos produtos</span><span>{formatBRL(subtotalCents)}</span></div>
        {discountCents > 0 && (
          <div className="total-line"><span>Desconto PIX ({COMMERCE.pixDiscountPercent}%, só nos produtos)</span><span>-{formatBRL(discountCents)}</span></div>
        )}
        <div className="total-line">
          <span>Frete</span>
          <span className={shipping.status === 'free' ? 'summary-free' : ''}>{shippingLabel(shipping)}</span>
        </div>
        <div className="total-line total-final">
          <span>{pendingShipping ? 'Total parcial (sem frete)' : 'Total'}</span>
          <span>{formatBRL(totalCents)}</span>
        </div>
      </div>

      {shipping.status === 'paid' && shippingOptions.length > 1 && (
        <fieldset className="shipping-options" disabled={quoting || pending}>
          <legend>Modalidade de envio</legend>
          {shippingOptions.map((option) => (
            <label key={option.id} className="shipping-option">
              <input
                type="radio"
                name="shipping-service"
                value={option.id}
                checked={quote?.shipping.serviceId === option.id}
                onChange={() => onShippingServiceChange(option.id as ShippingServiceId)}
              />
              <span className="shipping-option-name">{option.service}</span>
              <span className="shipping-option-price">{option.priceCents === null ? '—' : formatBRL(option.priceCents)}</span>
              {option.estimatedDays && <small>até {option.estimatedDays.max} {option.estimatedDays.max === 1 ? 'dia' : 'dias'} após a postagem</small>}
            </label>
          ))}
        </fieldset>
      )}
      {shipping.status === 'paid' && shippingOptions.length <= 1 && quote?.shipping.service && (
        <p className="secure-info">Envio: {quote.shipping.service}{chosenDays ? `, até ${chosenDays.max} ${chosenDays.max === 1 ? 'dia' : 'dias'} após a postagem` : ''}.</p>
      )}
      {shipping.status === 'free' && <p className="checkout-notice checkout-notice--ok">Frete grátis nesta compra (envio por PAC).</p>}
      {pendingShipping && (
        <p className="checkout-notice" role="note">
          {SHIPPING_PENDING_NOTICE} O total acima ainda não é definitivo.
          {missing > 0 && <> Faltam {formatBRL(missing)} em produtos para o frete grátis ({FREE_SHIPPING_REGIONS_LABEL}).</>}
        </p>
      )}
      {paymentMethod === 'card' && <p className="secure-info">Cartão de crédito {installmentsLabel()}. {onlinePayment ? 'As condições de cada parcela aparecem na hora do pagamento.' : 'As condições do parcelamento são confirmadas pela loja.'}</p>}
      {production && <p className="secure-info">{production}</p>}

      {error && <p className="checkout-error" role="alert">{error}</p>}

      <button type="submit" form={formId} className="finalizar-btn" disabled={pending || disabled}>
        {pending ? 'Registrando pedido...' : 'Registrar pedido'}
      </button>

      <div className="secure-info">
        O pedido é registrado como aguardando pagamento e só é confirmado após o pagamento.
      </div>
    </div>
  );
}
