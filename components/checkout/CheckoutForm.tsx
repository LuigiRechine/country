'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import AddressForm, { type AddressDto } from '@/components/account/AddressForm';
import { COMMERCE, type PaymentMethod } from '@/config/commerce';
import { formatCep } from '@/lib/format';
import '@/styles/checkoutForm.css';

interface CheckoutFormProps {
  id: string;
  userName: string;
  addresses: AddressDto[];
  addressId: string;
  paymentMethod: PaymentMethod;
  installments: number;
  onAddressChange: (id: string) => void;
  onPaymentChange: (method: PaymentMethod) => void;
  onInstallmentsChange: (n: number) => void;
  onSubmit: () => void;
}

const PAYMENT_LABEL: Record<PaymentMethod, { title: string; hint: string }> = {
  pix: { title: 'PIX', hint: `Desconto de ${COMMERCE.pixDiscountPercent}%` },
  card: { title: 'Cartão de crédito', hint: `Até ${COMMERCE.maxCardInstallments}x` },
};

export default function CheckoutForm({
  id, userName, addresses, addressId, paymentMethod, installments,
  onAddressChange, onPaymentChange, onInstallmentsChange, onSubmit,
}: CheckoutFormProps) {
  const [adding, setAdding] = useState(false);

  // Garante um endereço selecionado válido (o padrão, ou o primeiro).
  useEffect(() => {
    if (addresses.length && !addresses.some((a) => a.id === addressId)) {
      onAddressChange((addresses.find((a) => a.isDefault) ?? addresses[0]).id);
    }
  }, [addresses, addressId, onAddressChange]);

  return (
    <form id={id} className="checkout-form" onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
      <h2>Endereço de Entrega</h2>

      {addresses.length > 0 && (
        <div className="address-options" role="radiogroup" aria-label="Endereço de entrega">
          {addresses.map((a) => (
            <label key={a.id} className={`address-option ${addressId === a.id ? 'active' : ''}`}>
              <input type="radio" name="address" value={a.id} checked={addressId === a.id} onChange={() => onAddressChange(a.id)} />
              <span>
                <strong>{a.label || a.recipient}</strong>
                <span>{a.recipient}</span>
                <span>{a.street}, {a.number}{a.complement ? ` – ${a.complement}` : ''} – {a.district}</span>
                <span>{a.city}/{a.state} • CEP {formatCep(a.cep)}</span>
              </span>
            </label>
          ))}
        </div>
      )}

      {adding || addresses.length === 0 ? (
        <AddressForm defaultRecipient={userName} onSaved={() => setAdding(false)} onCancel={addresses.length ? () => setAdding(false) : undefined} />
      ) : (
        <p className="checkout-address-links">
          <button type="button" className="ghost-btn" onClick={() => setAdding(true)}>Usar outro endereço</button>{' '}
          <Link href="/minha-conta?aba=enderecos" className="auth-link">Gerenciar endereços</Link>
        </p>
      )}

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
              <strong>{PAYMENT_LABEL[method].title}</strong>
              <span>{PAYMENT_LABEL[method].hint}</span>
            </div>
          </button>
        ))}
      </div>

      {paymentMethod === 'card' && (
        <label className="installments-row">
          Parcelas desejadas
          <select value={installments} onChange={(e) => onInstallmentsChange(Number(e.target.value))}>
            {Array.from({ length: COMMERCE.maxCardInstallments }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>{n}x</option>
            ))}
          </select>
        </label>
      )}

      <p className="pix-info">
        O pagamento online ainda não está disponível. Depois de registrar o pedido, combine o pagamento com a loja pelo WhatsApp.
      </p>
    </form>
  );
}
