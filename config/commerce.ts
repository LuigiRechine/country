// Regras comerciais oficiais. Valores monetários em centavos.
// `null` significa "ainda não informado": a interface não deve inventar um valor.

interface CommerceRules {
  freeShippingThresholdCents: number;
  paidShippingFeeCents: number | null;
  pixDiscountPercent: number;
  maxCardInstallments: number;
  paymentMethods: readonly ('pix' | 'card')[];
  productionTimeDays: number | null;
}

export const COMMERCE: CommerceRules = {
  freeShippingThresholdCents: 39900,
  paidShippingFeeCents: null,
  pixDiscountPercent: 5,
  // Não anunciar "sem juros" sem confirmação da loja.
  maxCardInstallments: 10,
  paymentMethods: ['pix', 'card'],
  productionTimeDays: null,
};

export type PaymentMethod = CommerceRules['paymentMethods'][number];
