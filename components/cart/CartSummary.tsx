'use client';

import Link from 'next/link';
import { ShieldCheck, Truck } from 'lucide-react';
import { useCart } from '@/context/CartContext';
import { COMMERCE, FREE_SHIPPING_REGIONS_LABEL } from '@/config/commerce';
import { formatBRL } from '@/lib/money';
import { installmentsLabel, orderTotals } from '@/lib/pricing';
import { reachesFreeShippingThreshold, remainingForFreeShipping } from '@/lib/shipping';
import '@/styles/cartSummary.css';

export default function CartSummary() {
  const { subtotalCents, totalItens } = useCart();

  // Sem endereço ainda não se sabe a região: o frete é calculado no checkout, pelo CEP.
  const { totalCents } = orderTotals(subtotalCents);
  const freteGratis = reachesFreeShippingThreshold(subtotalCents);
  const faltaParaFreteGratis = remainingForFreeShipping(subtotalCents);
  const progressoPct = Math.min((subtotalCents / COMMERCE.freeShippingThresholdCents) * 100, 100);

  return (
    <aside className="cart-summary">

      <h2 className="cart-summary-title">Resumo do Pedido</h2>

      {/* Barra de progresso frete grátis */}
      <div className="cart-summary-frete-progress">
        <div className="cart-summary-frete-bar">
          <div
            className="cart-summary-frete-fill"
            style={{ width: `${progressoPct}%` }}
          />
        </div>
        {freteGratis ? (
          <p className="cart-summary-frete-msg cart-summary-frete-msg--ok">
            🎉 Frete grátis no PAC para {FREE_SHIPPING_REGIONS_LABEL}!
          </p>
        ) : (
          <p className="cart-summary-frete-msg">
            Faltam <strong>{formatBRL(faltaParaFreteGratis)}</strong> para frete grátis ({FREE_SHIPPING_REGIONS_LABEL})
          </p>
        )}
      </div>

      {/* Linhas de valores */}
      <div className="cart-summary-rows">
        <div className="cart-summary-row">
          <span>Subtotal ({totalItens} {totalItens === 1 ? 'item' : 'itens'})</span>
          <span>{formatBRL(subtotalCents)}</span>
        </div>
        <div className="cart-summary-row">
          <span>Frete</span>
          <span>Calculado no checkout</span>
        </div>
        <div className="cart-summary-divider" />
        <div className="cart-summary-row cart-summary-row--total">
          <span>Total sem frete</span>
          <span>{formatBRL(totalCents)}</span>
        </div>
        <p className="cart-summary-parcelas cart-summary-pending" role="note">O frete é calculado no checkout, pelo CEP do endereço de entrega.</p>
        <p className="cart-summary-parcelas">
          {COMMERCE.pixDiscountPercent}% de desconto nos produtos no PIX, ou {installmentsLabel()}
        </p>
      </div>

      {/* CTA */}
      <Link href="/checkout" className="cart-summary-btn">
        Finalizar Compra
      </Link>

      <Link href="/produtos" className="cart-summary-continue">
        Continuar Comprando
      </Link>

      {/* Selos de confiança */}
      <div className="cart-summary-trust">
        <div className="cart-summary-trust-item">
          <ShieldCheck size={16} strokeWidth={1.8} />
          <span>Pedido confirmado com a loja pelo WhatsApp</span>
        </div>
        <div className="cart-summary-trust-item">
          <Truck size={16} strokeWidth={1.8} />
          <span>Entrega para todo o Brasil</span>
        </div>
      </div>

    </aside>
  );
}
