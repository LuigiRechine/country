/** Converte um preço em reais para centavos inteiros. */
export const toCents = (reais: number) => Math.round(reais * 100);

export const formatBRL = (cents: number) =>
  (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
