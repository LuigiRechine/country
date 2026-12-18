// Regras comerciais oficiais. Valores monetários em centavos.
// `null` significa "ainda não informado": a interface não deve inventar um valor.

interface CommerceRules {
  freeShippingThresholdCents: number;
  /** UFs de destino com frete grátis (Sul, Sudeste e Centro-Oeste). */
  freeShippingStates: readonly string[];
  /** Modalidade usada no frete grátis. */
  freeShippingServiceId: ShippingServiceId;
  paidShippingFeeCents: number | null;
  pixDiscountPercent: number;
  maxCardInstallments: number;
  paymentMethods: readonly ('pix' | 'card')[];
  productionTimeDays: number | null;
  /** Horas para pagar um pedido pelo site. Depois disso ele é cancelado sozinho. */
  paymentDeadlineHours: number;
}

export const COMMERCE: CommerceRules = {
  // Decisão do usuário (2026-12-18): a partir de R$ 300,00 em produtos (antes do desconto PIX),
  // frete grátis SÓ no PAC e SÓ para Sul, Sudeste e Centro-Oeste. Norte e Nordeste pagam.
  freeShippingThresholdCents: 30000,
  freeShippingStates: [
    'PR', 'SC', 'RS',             // Sul
    'SP', 'RJ', 'MG', 'ES',       // Sudeste
    'MT', 'MS', 'GO', 'DF',       // Centro-Oeste
  ],
  freeShippingServiceId: 'pac',
  paidShippingFeeCents: null,
  pixDiscountPercent: 5,
  // Não anunciar "sem juros" sem confirmação da loja.
  maxCardInstallments: 10,
  paymentMethods: ['pix', 'card'],
  productionTimeDays: null,
  // Padrão técnico escolhido no desenvolvimento; a loja pode mudar aqui.
  paymentDeadlineHours: 48,
};

/** Modalidades de envio oferecidas (Correios). */
export const SHIPPING_SERVICES = [
  { id: 'pac', name: 'PAC' },
  { id: 'sedex', name: 'SEDEX' },
] as const;
export type ShippingServiceId = (typeof SHIPPING_SERVICES)[number]['id'];

/** Texto das regiões com frete grátis, para exibição. */
export const FREE_SHIPPING_REGIONS_LABEL = 'Sul, Sudeste e Centro-Oeste';

export type PaymentMethod = CommerceRules['paymentMethods'][number];
