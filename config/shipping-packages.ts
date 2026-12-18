// Caixa padrão de envio por categoria (decisão do usuário em 2026-12-18): peso do produto já
// embalado e medidas externas da caixa. Valores informados pela loja; `null` = ainda não
// informado, e aí o frete fica "a calcular" (nunca estimar).
// Um produto com peso e medidas próprios no banco (Product.weightGrams etc.) usa os dele.

export interface ShippingPackage {
  /** Peso do produto embalado, em gramas. */
  weightGrams: number;
  /** Medidas externas da caixa, em milímetros. */
  lengthMm: number;
  widthMm: number;
  heightMm: number;
}

/** Chave: nome da categoria, como no catálogo. */
export const SHIPPING_PACKAGES: Record<string, ShippingPackage | null> = {
  Botas: null,
  'Calças': null,
  Camisas: null,
  'Chapéus': null,
  Cintos: null,
};
