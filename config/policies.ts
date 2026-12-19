// Prazos e condições das páginas de políticas (trocas, garantia, cancelamentos).
// Altere aqui: nenhuma página deve repetir estes valores.
//
// PROPOSTA, aguarda a revisão do jurídico e dos proprietários:
// docs/pendencias/politicas-revisao-juridica.md

export const POLICIES = {
  /** Direito de arrependimento (CDC, art. 49), em dias corridos do recebimento. Mínimo legal: não reduzir. */
  regretDays: 7,
  /** Troca por tamanho, cor ou modelo, em dias corridos do recebimento. Escolha da loja. */
  exchangeDays: 7,
  /** Garantia legal de produto durável (CDC, art. 26, II), em dias. Mínimo legal: não reduzir. */
  legalWarrantyDays: 90,
  /** Prazo máximo para resolver um defeito (CDC, art. 18, § 1º), em dias. */
  repairMaxDays: 30,
  /** Reembolso por PIX, em dias úteis. Escolha da loja (referência: Country Style). */
  pixRefundBusinessDays: 7,
  /** Dias úteis entre o pagamento confirmado e a postagem. `null` = não informado, nada é exibido. */
  dispatchBusinessDays: null as number | null,
  updatedAt: 'Dezembro de 2026',
} as const;
