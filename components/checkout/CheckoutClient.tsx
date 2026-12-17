'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import WhatsAppButton from '@/components/layout/WhatsAppButton';
import CheckoutSummary from '@/components/checkout/CheckoutSummary';
import CheckoutForm from '@/components/checkout/CheckoutForm';
import type { AddressDto } from '@/components/account/AddressForm';
import { createOrderAction } from '@/app/actions/orders';
import { useCart } from '@/context/CartContext';
import type { PaymentMethod } from '@/config/commerce';
import '@/styles/checkout.css';

const FORM_ID = 'checkout-form';

export default function CheckoutClient({ userName, addresses }: { userName: string; addresses: AddressDto[] }) {
  const { items: cart, subtotalCents, hydrated, clearCart } = useCart();
  const router = useRouter();
  const [addressId, setAddressId] = useState(addresses.find((a) => a.isDefault)?.id ?? addresses[0]?.id ?? '');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('pix');
  const [installments, setInstallments] = useState(1);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A mesma chave em tentativas repetidas devolve o mesmo pedido (sem duplicar).
  const idempotencyKey = useRef(crypto.randomUUID());

  const handleSubmit = async () => {
    if (!addressId) { setError('Escolha ou cadastre um endereço de entrega.'); return; }
    setPending(true);
    setError(null);
    const result = await createOrderAction({
      items: cart.map((i) => ({ productId: i.productId, color: i.cor, size: i.tamanho, quantity: i.quantidade })),
      addressId,
      paymentMethod: paymentMethod === 'pix' ? 'PIX' : 'CREDIT_CARD',
      installments: paymentMethod === 'card' ? installments : undefined,
      idempotencyKey: idempotencyKey.current,
    });
    if (result.ok) {
      clearCart();
      router.push(`/pedidos/${result.code}?novo=1`);
      return;
    }
    setPending(false);
    if (result.code === 'UNAUTHENTICATED') { router.push('/login?next=/checkout'); return; }
    setError(result.error);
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
              <p><Link href="/minha-conta?aba=pedidos" className="auth-link">Ver meus pedidos</Link></p>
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
                userName={userName}
                addresses={addresses}
                addressId={addressId}
                paymentMethod={paymentMethod}
                installments={installments}
                onAddressChange={setAddressId}
                onPaymentChange={setPaymentMethod}
                onInstallmentsChange={setInstallments}
                onSubmit={handleSubmit}
              />
            </div>
            <div className="checkout-right">
              <CheckoutSummary
                cart={cart}
                subtotalCents={subtotalCents}
                paymentMethod={paymentMethod}
                formId={FORM_ID}
                pending={pending}
                disabled={!addressId}
                error={error}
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
