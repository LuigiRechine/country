// Única fonte da regra de frete, usada por carrinho, checkout e página do produto.
import { COMMERCE } from '@/config/commerce';
import { formatBRL } from '@/lib/money';

export type ShippingQuote =
  | { status: 'free'; amountCents: 0 }
  | { status: 'paid'; amountCents: number }
  | { status: 'pending'; amountCents: null };

export interface ShippingRequest {
  subtotalCents: number;
  /** Reservado para o futuro cálculo por CEP (hoje não altera o resultado). */
  cep?: string;
}

export function quoteShipping(
  { subtotalCents }: ShippingRequest,
  paidFeeCents: number | null = COMMERCE.paidShippingFeeCents,
): ShippingQuote {
  if (subtotalCents >= COMMERCE.freeShippingThresholdCents) return { status: 'free', amountCents: 0 };
  if (paidFeeCents === null) return { status: 'pending', amountCents: null };
  return { status: 'paid', amountCents: paidFeeCents };
}

export const remainingForFreeShipping = (subtotalCents: number) =>
  Math.max(0, COMMERCE.freeShippingThresholdCents - subtotalCents);

export const shippingLabel = (quote: ShippingQuote) =>
  quote.status === 'free' ? 'Grátis' : quote.status === 'paid' ? formatBRL(quote.amountCents) : 'A calcular';

export const normalizeCep = (value: string) => value.replace(/\D/g, '').slice(0, 8);
export const isValidCep = (value: string) => /^\d{8}$/.test(value.replace(/[-\s.]/g, ''));
