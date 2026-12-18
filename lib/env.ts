import { z } from 'zod';

const blank = (v: unknown) => (v === '' ? undefined : v);

const schema = z.object({
  DATABASE_URL: z.string().min(1, 'DATABASE_URL é obrigatória'),
  INTERNAL_API_TOKEN: z.preprocess(blank, z.string().min(32, 'mínimo de 32 caracteres').optional()),
  ERP_INBOUND_TOKEN: z.preprocess(blank, z.string().min(32, 'mínimo de 32 caracteres').optional()),
  ERP_ADAPTER: z.preprocess(blank, z.enum(['not-connected']).default('not-connected')),
  /** Endereço base do serviço de CEP. O padrão é o ViaCEP; mude só para testes/homologação. */
  VIACEP_BASE_URL: z.preprocess(blank, z.string().url().default('https://viacep.com.br/ws')),
  /** Tempo máximo (ms) da consulta de CEP. */
  CEP_TIMEOUT_MS: z.preprocess(blank, z.coerce.number().int().min(500).max(15000).default(4000)),

  // ─── Pagamentos (Mercado Pago, API de Orders; ver ADR-008) ────────────────
  /** Credencial SECRETA do servidor. Nunca enviar ao navegador nem registrar em logs. */
  MERCADOPAGO_ACCESS_TOKEN: z.preprocess(blank, z.string().min(20).optional()),
  /** Chave pública, usada pelo formulário de cartão no navegador. */
  MERCADOPAGO_PUBLIC_KEY: z.preprocess(blank, z.string().min(10).optional()),
  /** Assinatura secreta das notificações (Webhooks > Configurar notificações). */
  MERCADOPAGO_WEBHOOK_SECRET: z.preprocess(blank, z.string().min(16).optional()),
  /**
   * `sandbox` (padrão) ou `production`. Em sandbox, notificações com `live_mode: true` são
   * recusadas. Produção só deve ser ligada com as credenciais da conta da loja.
   */
  MERCADOPAGO_MODE: z.preprocess(blank, z.enum(['sandbox', 'production']).default('sandbox')),
  /** Endereço base da API. Mude só em testes automatizados. */
  MERCADOPAGO_API_BASE_URL: z.preprocess(blank, z.string().url().default('https://api.mercadopago.com')),
  /** Tempo máximo (ms) de cada chamada à API. */
  MERCADOPAGO_TIMEOUT_MS: z.preprocess(blank, z.coerce.number().int().min(1000).max(20000).default(10000)),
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
