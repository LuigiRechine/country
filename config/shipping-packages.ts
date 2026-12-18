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

/**
 * Pacote padrão de TODO pedido, informado pelo usuário em 2026-12-18: é o que consta no contrato
 * da loja com os Correios. Vale para qualquer quantidade e categoria; a loja só foge dele quando
 * a encomenda passa muito disso, e nesse caso arca com a diferença (decisão da loja: manter sempre
 * este padrão). Medidas em mm: 100 × 100 × 50 cm é recusado pelos Correios (ERP-008, acima do
 * limite); 100 × 100 × 50 mm foi aceito na consulta real. `null` desliga e volta à caixa por categoria.
 */
export const STANDARD_ORDER_PACKAGE: ShippingPackage | null = {
  weightGrams: 300,
  lengthMm: 100,
  widthMm: 100,
  heightMm: 50,
};

/** Reserva, usada só se STANDARD_ORDER_PACKAGE for null. Chave: nome da categoria, como no catálogo. */
export const SHIPPING_PACKAGES: Record<string, ShippingPackage | null> = {
  Botas: null,
  'Calças': null,
  Camisas: null,
  'Chapéus': null,
  Cintos: null,
};
