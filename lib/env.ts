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

  // ─── Frete (Correios, API oficial com contrato) ─────────────────────────────
  /** Usuário (login) do Meu Correios da empresa. */
  CORREIOS_USUARIO: z.preprocess(blank, z.string().min(3).optional()),
  /** Código de acesso às APIs, gerado no CWS ("Gestão de acesso a APIs"). SECRETO. */
  CORREIOS_CODIGO_ACESSO: z.preprocess(blank, z.string().min(8).optional()),
  /** Número do cartão de postagem do contrato. */
  CORREIOS_CARTAO_POSTAGEM: z.preprocess(blank, z.string().regex(/^\d{6,20}$/).optional()),
  /** Número do contrato e da DR (diretoria regional), se o contrato exigir na cotação. */
  CORREIOS_CONTRATO: z.preprocess(blank, z.string().regex(/^\d{4,20}$/).optional()),
  CORREIOS_DR: z.preprocess(blank, z.coerce.number().int().min(1).max(99).optional()),
  /** Códigos dos serviços no contrato (padrões do manual: 03298 PAC, 03220 SEDEX). */
  CORREIOS_SERVICO_PAC: z.preprocess(blank, z.string().regex(/^\d{5}$/).default('03298')),
  CORREIOS_SERVICO_SEDEX: z.preprocess(blank, z.string().regex(/^\d{5}$/).default('03220')),
  /** Produção: https://api.correios.com.br — homologação: https://apihom.correios.com.br */
  CORREIOS_API_BASE_URL: z.preprocess(blank, z.string().url().default('https://api.correios.com.br')),
  CORREIOS_TIMEOUT_MS: z.preprocess(blank, z.coerce.number().int().min(1000).max(20000).default(8000)),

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

  // ─── Avisos (e-mail pelo Resend, WhatsApp pela Cloud API da Meta; ver ADR-012) ─
  /** Chave SECRETA do Resend. Sem ela (ou sem EMAIL_FROM) nenhum e-mail é enviado. */
  RESEND_API_KEY: z.preprocess(blank, z.string().min(10).optional()),
  /** Remetente de um domínio verificado no Resend, ex.: "Estação Country <pedidos@dominio.com.br>". */
  EMAIL_FROM: z.preprocess(blank, z.string().regex(/^[^<>\r\n]*<?[^\s@<>]+@[^\s@<>]+>?$/).optional()),
  /** Caixa da loja avisada quando uma venda é paga. Vazio: a loja não recebe esse aviso. */
  STORE_NOTIFICATION_EMAIL: z.preprocess(blank, z.string().email().optional()),
  /** Caixa técnica avisada quando o site tem um erro inesperado. */
  ALERT_EMAIL: z.preprocess(blank, z.string().email().optional()),
  /** Token SECRETO e id do número na WhatsApp Cloud API. Sem os dois, nada é enviado. */
  WHATSAPP_ACCESS_TOKEN: z.preprocess(blank, z.string().min(20).optional()),
  WHATSAPP_PHONE_NUMBER_ID: z.preprocess(blank, z.string().regex(/^\d{5,30}$/).optional()),
  WHATSAPP_API_VERSION: z.preprocess(blank, z.string().regex(/^v\d{2}\.\d$/).default('v27.0')),

  /** Segredo da rotina automática (/api/cron/manutencao). A Vercel o envia como Bearer. */
  CRON_SECRET: z.preprocess(blank, z.string().min(32, 'mínimo de 32 caracteres').optional()),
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
