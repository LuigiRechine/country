// Regras comerciais de frete, seguras para o navegador (sem banco nem rede).
// Carrinho, checkout, página do produto e pedidos usam estas mesmas regras.
// Provedores de frete (cálculo por CEP) ficam em ./provider.ts e ./calculate.ts.
import { COMMERCE, FREE_SHIPPING_REGIONS_LABEL, type ShippingServiceId } from '@/config/commerce';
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
  /** UF de destino (do endereço): decide se há frete grátis. */
  destinationState?: string;
  /** Modalidade escolhida pelo cliente; sem ela, usa a mais barata. */
  serviceId?: ShippingServiceId;
  /** Itens com peso e dimensões, quando a loja os informar. */
  items?: ShippingItem[];
}

export interface ShippingItem {
  productId: number;
  variantId: number | null;
  quantity: number;
  unitPriceCents: number;
  /** Categoria do produto: define a caixa padrão quando o produto não tem medidas próprias. */
  category?: string | null;
  /** Nulos enquanto a loja não informar: nunca estimar. */
  weightGrams: number | null;
  lengthMm: number | null;
  widthMm: number | null;
  heightMm: number | null;
}

/** A UF de destino está nas regiões com frete grátis (Sul, Sudeste e Centro-Oeste)? */
export const isFreeShippingState = (state: string | null | undefined) =>
  Boolean(state) && COMMERCE.freeShippingStates.includes(state!.trim().toUpperCase());

/** O subtotal dos produtos (antes do desconto PIX) atinge o valor do frete grátis? */
export const reachesFreeShippingThreshold = (subtotalCents: number) => subtotalCents >= COMMERCE.freeShippingThresholdCents;

/** Frete grátis: subtotal a partir do limite E destino no Sul, Sudeste ou Centro-Oeste. */
export const qualifiesForFreeShipping = (subtotalCents: number, state: string | null | undefined) =>
  reachesFreeShippingThreshold(subtotalCents) && isFreeShippingState(state);

/** Frase única da regra, para as telas. */
export const FREE_SHIPPING_RULE_TEXT =
  `Frete grátis no PAC a partir de ${formatBRL(COMMERCE.freeShippingThresholdCents)} em produtos para ${FREE_SHIPPING_REGIONS_LABEL}.`;

/**
 * Regra comercial síncrona: frete grátis a partir do limite para as regiões contempladas;
 * fora disso usa a tarifa fixa configurada, e sem tarifa o frete fica PENDENTE (nunca é
 * inventado nem presumido grátis). Sem UF de destino, não há como saber se é grátis.
 */
export function quoteShipping(
  { subtotalCents, destinationState }: Pick<ShippingRequest, 'subtotalCents' | 'destinationState'>,
  paidFeeCents: number | null = COMMERCE.paidShippingFeeCents,
): ShippingQuote {
  if (qualifiesForFreeShipping(subtotalCents, destinationState)) return { status: 'free', amountCents: 0 };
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
