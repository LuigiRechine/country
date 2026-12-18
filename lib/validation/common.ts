import { z } from 'zod';
import { isValidCep } from '@/lib/shipping/cep';

const clean = (v: string) => v.trim().replace(/\s+/g, ' ');

export const personName = z.string().transform(clean).pipe(z.string().min(2, 'Informe o nome completo.').max(120, 'Nome muito longo.'));

export const email = z
  .string()
  .transform((v) => v.trim().toLowerCase())
  .pipe(z.string().max(254, 'E-mail muito longo.').regex(/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, 'Informe um e-mail válido.'));

/** Telefone brasileiro com DDD (10 ou 11 dígitos). Vazio vira null. */
export const optionalPhone = z
  .string()
  .optional()
  .transform((v) => (v ?? '').replace(/\D/g, ''))
  .pipe(z.string().refine((v) => v === '' || /^\d{10,11}$/.test(v), 'Informe o telefone com DDD.'))
  .transform((v) => (v === '' ? null : v));

export const password = z
  .string()
  .min(10, 'A senha precisa ter pelo menos 10 caracteres.')
  .max(128, 'A senha pode ter no máximo 128 caracteres.');

export const cep = z
  .string()
  .transform((v) => v.replace(/\D/g, ''))
  .pipe(z.string().regex(/^\d{8}$/, 'CEP deve ter 8 números.'))
  .refine((v) => isValidCep(v), 'CEP inválido.');

export const uf = z
  .string()
  .transform((v) => v.trim().toUpperCase())
  .pipe(z.string().regex(/^[A-Z]{2}$/, 'Use a sigla do estado, ex.: SP.'));

export const text = (label: string, min: number, max: number) =>
  z.string().transform(clean).pipe(z.string().min(min, `Informe ${label}.`).max(max, `${label} muito longo.`));

export const optionalText = (max: number) =>
  z.string().optional().transform((v) => { const t = clean(v ?? ''); return t === '' ? null : t; })
    .pipe(z.string().max(max, 'Texto muito longo.').nullable());

/** Converte os erros do Zod em { campo: mensagem } para formulários. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || '_';
    out[key] ??= issue.message;
  }
  return out;
}
