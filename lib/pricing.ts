import { COMMERCE, type PaymentMethod } from '@/config/commerce';
import { quoteShipping, type ShippingQuote } from '@/lib/shipping';

export const pixDiscountCents = (amountCents: number) =>
  Math.round((amountCents * COMMERCE.pixDiscountPercent) / 100);

export const pixPriceCents = (amountCents: number) => amountCents - pixDiscountCents(amountCents);

/**
 * Totais de um pedido. O frete grátis considera o subtotal dos produtos antes do
 * desconto PIX, e o desconto PIX não incide sobre o frete.
 */
export function orderTotals(
  subtotalCents: number,
  method?: PaymentMethod,
  /** Frete já definido (ex.: pelo provedor, no servidor). Sem ele usa a regra comercial local. */
  shipping: ShippingQuote = quoteShipping({ subtotalCents }),
) {
  const discountCents = method === 'pix' ? pixDiscountCents(subtotalCents) : 0;
  return {
    subtotalCents,
    discountCents,
    shipping,
    /** Quando o frete está pendente, o total NÃO o inclui. */
    totalCents: subtotalCents - discountCents + (shipping.amountCents ?? 0),
  };
}

export const installmentsLabel = () => `em até ${COMMERCE.maxCardInstallments}x no cartão`;

export const productionTimeLabel = (days: number | null = COMMERCE.productionTimeDays) =>
  days === null ? null : `Prazo de produção: ${days} ${days === 1 ? 'dia' : 'dias'}`;
