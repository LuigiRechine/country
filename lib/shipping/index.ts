// Regras comerciais de frete, seguras para o navegador (sem banco nem rede).
// Carrinho, checkout, página do produto e pedidos usam estas mesmas regras.
// Provedores de frete (cálculo por CEP) ficam em ./provider.ts e ./calculate.ts.
import { COMMERCE } from '@/config/commerce';
import { formatBRL } from '@/lib/money';

export { isValidCep, maskCep, normalizeCep } from '@/lib/shipping/cep';

export type ShippingQuote =
  | { status: 'free'; amountCents: 0 }
  | { status: 'paid'; amountCents: number }
  | { status: 'pending'; amountCents: null };

export interface ShippingRequest {
  /** Subtotal dos produtos, em centavos, ANTES do desconto PIX. */
  subtotalCents: number;
  /** CEP de origem (por padrão, o da loja). */
  originCep?: string;
  /** CEP de destino (8 dígitos). */
  destinationCep?: string;
  /** Itens com peso e dimensões, quando a loja os informar. */
  items?: ShippingItem[];
}

export interface ShippingItem {
  productId: number;
  variantId: number | null;
  quantity: number;
  unitPriceCents: number;
  /** Nulos enquanto a loja não informar: nunca estimar. */
  weightGrams: number | null;
  lengthMm: number | null;
  widthMm: number | null;
  heightMm: number | null;
}

/**
 * Regra comercial síncrona: frete grátis a partir do limite; abaixo dele usa a tarifa fixa
 * configurada, e sem tarifa o frete fica PENDENTE (nunca é inventado nem presumido grátis).
 */
export function quoteShipping(
  { subtotalCents }: Pick<ShippingRequest, 'subtotalCents'>,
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

/** Aviso padrão exibido sempre que o frete estiver pendente. */
export const SHIPPING_PENDING_NOTICE =
  'Frete a calcular. O valor final será confirmado pela equipe da loja antes do pagamento.';
