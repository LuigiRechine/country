// A API de Orders usa valores em texto com 2 casas ("50.00"). Conversão exata, sem ponto flutuante.

export function centsToAmount(cents: number): string {
  if (!Number.isInteger(cents) || cents < 0) throw new Error('Valor em centavos inválido.');
  const reais = Math.floor(cents / 100);
  const rest = cents % 100;
  return `${reais}.${rest.toString().padStart(2, '0')}`;
}

/** Aceita "50", "50.0", "50.00" ou número; devolve null se o formato não for reconhecido. */
export function amountToCents(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const text = typeof value === 'number' ? value.toFixed(2) : value.trim();
  const match = /^(\d{1,15})(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? '0').padEnd(2, '0'));
}
