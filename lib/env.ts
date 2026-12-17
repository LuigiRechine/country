import { z } from 'zod';

const blank = (v: unknown) => (v === '' ? undefined : v);

const schema = z.object({
  DATABASE_URL: z.string().min(1, 'DATABASE_URL é obrigatória'),
  INTERNAL_API_TOKEN: z.preprocess(blank, z.string().min(32, 'mínimo de 32 caracteres').optional()),
  ERP_INBOUND_TOKEN: z.preprocess(blank, z.string().min(32, 'mínimo de 32 caracteres').optional()),
  ERP_ADAPTER: z.preprocess(blank, z.enum(['not-connected']).default('not-connected')),
});

export type AppEnv = z.infer<typeof schema>;

let cached: AppEnv | null = null;

/** Variáveis de ambiente validadas (somente no servidor). */
export function env(): AppEnv {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Variáveis de ambiente inválidas: ${problems}`);
  }
  cached = parsed.data;
  return cached;
}

/** Apenas para testes. */
export const resetEnvCache = () => { cached = null; };
