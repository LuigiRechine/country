'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import WhatsAppButton from '@/components/layout/WhatsAppButton';
import CheckoutSummary from '@/components/checkout/CheckoutSummary';
import CheckoutForm from '@/components/checkout/CheckoutForm';
import CheckoutWhatsAppOptIn from '@/components/checkout/CheckoutWhatsAppOptIn';
import type { AddressDto } from '@/components/account/AddressForm';
import { createOrderAction, quoteOrderAction } from '@/app/actions/orders';
import type { OrderQuote } from '@/lib/services/order-service';
import { useCart } from '@/context/CartContext';
import type { PaymentMethod, ShippingServiceId } from '@/config/commerce';
import '@/styles/checkout.css';

const FORM_ID = 'checkout-form';

export default function CheckoutClient({ userName, addresses, onlinePayment, whatsappInvite }: {
  userName: string;
  addresses: AddressDto[];
  onlinePayment: boolean;
  /** Telefone atual (ou vazio) para o convite de avisos; null = não convidar. */
  whatsappInvite: string | null;
}) {
  const { items: cart, hydrated, clearCart } = useCart();
  const router = useRouter();
  // Fixado na abertura: depois de ativar, a confirmação continua na tela.
  const [invitePhone] = useState(whatsappInvite);
  const [addressId, setAddressId] = useState(addresses.find((a) => a.isDefault)?.id ?? addresses[0]?.id ?? '');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('pix');
  const [installments, setInstallments] = useState(1);
  const [shippingServiceId, setShippingServiceId] = useState<ShippingServiceId | undefined>(undefined);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Garante um endereço válido quando a lista muda (ex.: o selecionado foi alterado ou removido).
  const validAddressId = addresses.some((a) => a.id === addressId) ? addressId : (addresses.find((a) => a.isDefault)?.id ?? addresses[0]?.id ?? '');

  // O navegador envia só produto, cor, tamanho e quantidade. Preços, desconto e frete são do servidor.
  const items = useMemo(
    () => cart.map((i) => ({ productId: i.productId, color: i.cor, size: i.tamanho, quantity: i.quantidade })),
    [cart],
  );
  const orderInput = useMemo(
    () => ({ items, addressId: validAddressId, paymentMethod: paymentMethod === 'pix' ? ('PIX' as const) : ('CREDIT_CARD' as const), installments: paymentMethod === 'card' ? installments : undefined, shippingServiceId }),
    [items, validAddressId, paymentMethod, installments, shippingServiceId],
  );
  const fingerprint = JSON.stringify(orderInput);

  // Prévia calculada pelo servidor (a mesma função que cria o pedido).
  const [quote, setQuote] = useState<OrderQuote | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const quoteSeq = useRef(0);
  useEffect(() => {
    if (!hydrated || items.length === 0) return;
    const seq = ++quoteSeq.current;
    const timer = setTimeout(async () => {
      setQuoting(true);
      const result = await quoteOrderAction({ ...orderInput, addressId: orderInput.addressId || undefined });
      if (seq !== quoteSeq.current) return; // resposta antiga
      setQuoting(false);
      if (result.ok) {
        setQuote(result.quote);
        setQuoteError(null);
        // A modalidade escolhida deixou de valer (ex.: novo endereço com frete grátis, só PAC).
        if (result.quote.shipping.requestedServiceUnavailable) setShippingServiceId(undefined);
        return;
      }
      if (result.code === 'UNAUTHENTICATED') { router.push('/login?next=/checkout'); return; }
      setQuote(null);
      setQuoteError(result.error);
    }, 200);
    return () => clearTimeout(timer);
  }, [hydrated, items.length, orderInput, router]);

  // Tentativas IDÊNTICAS reutilizam a mesma chave (e nunca duplicam o pedido); se qualquer
  // dado mudar, uma chave nova é gerada.
  const keyRef = useRef<{ fingerprint: string; key: string } | null>(null);
  const currentKey = () => {
    if (keyRef.current?.fingerprint !== fingerprint) keyRef.current = { fingerprint, key: crypto.randomUUID() };
    return keyRef.current.key;
  };

  const submitting = useRef(false);
  const handleSubmit = async () => {
    if (submitting.current) return; // bloqueia cliques repetidos antes mesmo do React atualizar o botão
    if (!validAddressId) { setError('Escolha ou cadastre um endereço de entrega.'); return; }
    submitting.current = true;
    setPending(true);
    setError(null);
    const result = await createOrderAction({ ...orderInput, addressId: validAddressId, idempotencyKey: currentKey() });
    if (result.ok) {
      clearCart();
      router.push(`/pedidos/${result.code}?novo=1`);
      return;
    }
    submitting.current = false;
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
                addressId={validAddressId}
                paymentMethod={paymentMethod}
                installments={installments}
                onAddressChange={setAddressId}
                onPaymentChange={setPaymentMethod}
                onInstallmentsChange={setInstallments}
                onSubmit={handleSubmit}
                onlinePayment={onlinePayment}
              />
              {invitePhone !== null && <CheckoutWhatsAppOptIn phone={invitePhone} />}
            </div>
            <div className="checkout-right">
              <CheckoutSummary
                cart={cart}
                paymentMethod={paymentMethod}
                quote={quote}
                quoting={quoting}
                formId={FORM_ID}
                onlinePayment={onlinePayment}
                onShippingServiceChange={setShippingServiceId}
                pending={pending}
                disabled={!validAddressId || Boolean(quoteError)}
                error={error ?? quoteError}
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
