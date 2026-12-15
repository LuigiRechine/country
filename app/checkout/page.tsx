'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import WhatsAppButton from '@/components/layout/WhatsAppButton';
import CheckoutSummary from '@/components/checkout/CheckoutSummary';
import CheckoutForm from '@/components/checkout/CheckoutForm';
import { useCart } from '@/context/CartContext';
import type { PaymentMethod } from '@/config/commerce';
import { orderMessage, type DeliveryData } from '@/lib/order-message';
import { whatsappUrl } from '@/lib/whatsapp';
import '@/styles/checkout.css';

const FORM_ID = 'checkout-form';
const EMPTY_DELIVERY: DeliveryData = { nome: '', cep: '', rua: '', numero: '', bairro: '', cidade: '', estado: '' };

export default function CheckoutPage() {
  const { items: cart, subtotalCents, hydrated } = useCart();
  const router = useRouter();
  const [delivery, setDelivery] = useState(EMPTY_DELIVERY);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('pix');
  const [sentUrl, setSentUrl] = useState<string | null>(null);

  // Sem pagamento integrado, o pedido é encaminhado para a loja. O carrinho é
  // mantido porque nada foi confirmado.
  const handleSubmit = () => {
    const url = whatsappUrl(orderMessage(cart, delivery, paymentMethod));
    setSentUrl(url);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  if (!hydrated || cart.length === 0) {
    return (
      <div className="checkout-empty">
        <Navbar />
        <div className="empty-state">
          {!hydrated ? (
            <p role="status">Carregando carrinho…</p>
          ) : (
            <>
              <h2>Seu carrinho está vazio</h2>
              <p>Adicione produtos antes de finalizar a compra.</p>
              <button onClick={() => router.push('/produtos')}>Ver Produtos</button>
            </>
          )}
        </div>
        <Footer />
        <WhatsAppButton />
      </div>
    );
  }

  return (
    <>
      <Navbar />

      <div className="checkout-page">
        <div className="checkout-container">
          <h1 className="checkout-title">Finalizar Compra</h1>

          <div className="checkout-grid">
            <div className="checkout-left">
              <CheckoutForm
                id={FORM_ID}
                delivery={delivery}
                paymentMethod={paymentMethod}
                onDeliveryChange={(next) => { setDelivery(next); setSentUrl(null); }}
                onPaymentChange={(next) => { setPaymentMethod(next); setSentUrl(null); }}
                onSubmit={handleSubmit}
              />
            </div>

            <div className="checkout-right">
              <CheckoutSummary
                cart={cart}
                subtotalCents={subtotalCents}
                paymentMethod={paymentMethod}
                formId={FORM_ID}
                sentUrl={sentUrl}
              />
            </div>
          </div>
        </div>
      </div>

      <Footer />
      <WhatsAppButton />
    </>
  );
}
