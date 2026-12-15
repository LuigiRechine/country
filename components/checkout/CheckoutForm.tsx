'use client';

import { COMMERCE, type PaymentMethod } from '@/config/commerce';
import { PAYMENT_LABELS, type DeliveryData } from '@/lib/order-message';
import '@/styles/checkoutForm.css';

interface CheckoutFormProps {
  id: string;
  delivery: DeliveryData;
  paymentMethod: PaymentMethod;
  onDeliveryChange: (delivery: DeliveryData) => void;
  onPaymentChange: (method: PaymentMethod) => void;
  onSubmit: () => void;
}

const PAYMENT_HINTS: Record<PaymentMethod, string> = {
  pix: `Desconto de ${COMMERCE.pixDiscountPercent}%`,
  card: `Até ${COMMERCE.maxCardInstallments}x`,
};

export default function CheckoutForm({
  id, delivery, paymentMethod, onDeliveryChange, onPaymentChange, onSubmit,
}: CheckoutFormProps) {
  const field = (name: keyof DeliveryData, label: string, autoComplete: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <input
      type="text"
      name={name}
      placeholder={label}
      aria-label={label}
      autoComplete={autoComplete}
      required
      value={delivery[name]}
      onChange={(e) => onDeliveryChange({ ...delivery, [name]: e.target.value })}
      {...extra}
    />
  );

  return (
    <form
      id={id}
      className="checkout-form"
      onSubmit={(e) => { e.preventDefault(); onSubmit(); }}
    >
      <h2>Endereço de Entrega</h2>
      <div className="form-grid">
        {field('nome', 'Nome completo', 'name', { pattern: '.*\\S.*' })}
        {field('cep', 'CEP', 'postal-code', { inputMode: 'numeric', pattern: '\\d{5}-?\\d{3}', title: 'CEP com 8 números', maxLength: 9 })}
        {field('rua', 'Rua', 'address-line1', { pattern: '.*\\S.*' })}
        <div className="form-row">
          {field('numero', 'Número', 'address-line2', { pattern: '.*\\S.*' })}
          {field('bairro', 'Bairro', 'address-level3', { pattern: '.*\\S.*' })}
        </div>
        {field('cidade', 'Cidade', 'address-level2', { pattern: '.*\\S.*' })}
        {field('estado', 'Estado', 'address-level1', { pattern: '[A-Za-z]{2}', title: 'Sigla do estado, ex.: SP', maxLength: 2 })}
      </div>

      <h2>Forma de Pagamento</h2>

      <div className="payment-methods">
        {COMMERCE.paymentMethods.map((method) => (
          <button
            key={method}
            type="button"
            className={`payment-card ${paymentMethod === method ? 'active' : ''}`}
            onClick={() => onPaymentChange(method)}
            aria-pressed={paymentMethod === method}
          >
            <div className="payment-content">
              <strong>{PAYMENT_LABELS[method]}</strong>
              <span>{PAYMENT_HINTS[method]}</span>
            </div>
          </button>
        ))}
      </div>

      <p className="pix-info">
        O pagamento online ainda não está disponível. Envie o pedido pelo WhatsApp para combinar o pagamento com a loja.
      </p>
    </form>
  );
}
