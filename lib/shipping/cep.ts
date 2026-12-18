// Utilidades de CEP seguras para navegador e servidor (sem dependências).

/** Mantém só os dígitos (no máximo 8). Aceita "18200-170", "18200 170" etc. */
export const normalizeCep = (value: string) => value.replace(/\D/g, '').slice(0, 8);

/** Formata como 00000-000 enquanto o usuário digita. */
export function maskCep(value: string) {
  const d = normalizeCep(value);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

/**
 * CEP válido: 8 dígitos e dentro da faixa usada pelos Correios (a partir de 01000-000).
 * Valida só o FORMATO; se o CEP existe de fato é tarefa do serviço de consulta.
 */
export function isValidCep(value: string) {
  const digits = value.replace(/[-\s.]/g, '');
  return /^\d{8}$/.test(digits) && Number(digits) >= 1_000_000;
}
