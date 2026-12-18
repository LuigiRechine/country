'use client';

import { useState } from 'react';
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
  /** O servidor tem o pagamento online configurado. */
  onlinePayment: boolean;
}

const PAYMENT_LABEL: Record<PaymentMethod, { title: string; hint: string }> = {
  pix: { title: 'PIX', hint: `Desconto de ${COMMERCE.pixDiscountPercent}% nos produtos` },
  card: { title: 'Cartão de crédito', hint: `Até ${COMMERCE.maxCardInstallments}x` },
};

type Mode = 'select' | 'new' | 'edit';

export default function CheckoutForm({
  id, userName, addresses, addressId, paymentMethod, installments,
  onAddressChange, onPaymentChange, onInstallmentsChange, onSubmit, onlinePayment,
}: CheckoutFormProps) {
  const [mode, setMode] = useState<Mode>('select');
  const selected = addresses.find((a) => a.id === addressId);
  // Sem nenhum endereço cadastrado, o formulário de novo endereço já aparece aberto.
  const effectiveMode: Mode = addresses.length === 0 ? 'new' : mode;

  return (
    // Container (não <form>): o formulário de endereço fica aqui dentro e HTML não permite
    // formulários aninhados. O envio do pedido usa o <form> vazio no final, ligado ao botão do resumo.
    <div className="checkout-form">
      <h2>Endereço de Entrega</h2>

      {addresses.length > 0 && (
        <div className="address-options" role="radiogroup" aria-label="Endereço de entrega">
          {addresses.map((a) => (
            <label key={a.id} className={`address-option ${addressId === a.id ? 'active' : ''}`}>
              <input type="radio" name="address" value={a.id} checked={addressId === a.id} onChange={() => { onAddressChange(a.id); setMode('select'); }} />
              <span>
                <strong>{a.label || a.recipient}{addressId === a.id && <span className="badge-default">Entrega nesta compra</span>}</strong>
                <span>{a.recipient}</span>
                <span>{a.street}, {a.number}{a.complement ? ` – ${a.complement}` : ''} – {a.district}</span>
                <span>{a.city}/{a.state} • CEP {formatCep(a.cep)}</span>
              </span>
            </label>
          ))}
        </div>
      )}

      {effectiveMode === 'new' && (
        <AddressForm
          defaultRecipient={userName}
          onSaved={(savedId) => { if (savedId) onAddressChange(savedId); setMode('select'); }}
          onCancel={addresses.length ? () => setMode('select') : undefined}
        />
      )}
      {effectiveMode === 'edit' && selected && (
        <AddressForm
          key={selected.id}
          address={selected}
          onSaved={(savedId) => { if (savedId) onAddressChange(savedId); setMode('select'); }}
          onCancel={() => setMode('select')}
        />
      )}
      {effectiveMode === 'select' && addresses.length > 0 && (
        <p className="checkout-address-links">
          <button type="button" className="ghost-btn" onClick={() => setMode('new')}>Usar outro endereço</button>
          {selected && <button type="button" className="ghost-btn" onClick={() => setMode('edit')}>Editar este endereço</button>}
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
        {onlinePayment
          ? 'Depois de registrar o pedido, você faz o pagamento na página do pedido. Se o frete ainda precisar ser calculado, a loja combina o pagamento com você pelo WhatsApp.'
          : 'Depois de registrar o pedido, combine o pagamento com a loja pelo WhatsApp.'}
      </p>

      <form id={id} onSubmit={(e) => { e.preventDefault(); onSubmit(); }} />
    </div>
  );
}
