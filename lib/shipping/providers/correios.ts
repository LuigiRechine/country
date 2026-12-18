import { z } from 'zod';
import { SHIPPING_SERVICES, type ShippingServiceId } from '@/config/commerce';
import type { ShippingRequest } from '@/lib/shipping';
import type { ShippingPackage } from '@/config/shipping-packages';
import { buildParcel } from '@/lib/shipping/parcel';
import type { ShippingOption, ShippingProvider, ShippingProviderResult } from '@/lib/shipping/provider';

// Correios — API REST oficial (CWS), clientes com contrato. Conferido nos manuais oficiais
// (correios.com.br/atendimento/developers, 2026-12-18):
//  • Token: POST /token/v1/autentica/cartaopostagem, autenticação Basic (usuário Meu Correios +
//    código de acesso gerado no CWS), corpo { numero, contrato?, dr? }. Vigência de 24 h.
//  • Preço: GET /preco/v1/nacional/{coProduto}?cepOrigem&cepDestino&psObjeto(g)&tpObjeto=2
//    &comprimento&largura&altura(cm)&nuContrato&nuDR — Authorization: Bearer <token>.
//  • Prazo: GET /prazo/v1/nacional/{coProduto}?cepOrigem&cepDestino → prazoEntrega (dias corridos).
//  • Códigos de produto do manual: 03298 PAC, 03220 SEDEX (com contrato; podem variar por contrato).
// A CONFIRMAR na primeira chamada real (o Swagger exige login e os exemplos são imagens):
//  nomes dos campos da resposta do token (`token`, `expiraEm`) e do preço (`pcFinal`, texto
//  com vírgula decimal). O código aceita variações e, se não reconhecer, NÃO inventa valor:
//  o frete fica "a calcular".

export interface CorreiosConfig {
  user: string;
  accessCode: string;
  postingCard: string;
  contract?: string;
  dr?: number;
  baseUrl?: string;
  timeoutMs?: number;
  serviceCodes: Record<ShippingServiceId, string>;
  /** Pacote fixo por pedido; omitido = o da configuração da loja. null = caixa por categoria. */
  standardPackage?: ShippingPackage | null;
  fetchImpl?: typeof fetch;
}

// Formato confirmado na primeira consulta real (18/12/2026): expiraEm vem sem fuso ("AAAA-MM-DDTHH:MM:SS")
// e o fuso chega à parte, em zoneOffset ("-03:00"); cartaoPostagem traz o contrato e a DR do cartão.
const tokenSchema = z.object({
  token: z.string().min(10),
  expiraEm: z.string().optional(),
  zoneOffset: z.string().regex(/^[+-]\d{2}:\d{2}$/).optional(),
  cartaoPostagem: z.object({ contrato: z.string().optional(), dr: z.number().int().optional() }).passthrough().optional(),
}).passthrough();
const priceSchema = z.object({
  pcFinal: z.union([z.string(), z.number()]).optional(),
  txErro: z.string().optional(),
}).passthrough();
const deadlineSchema = z.object({ prazoEntrega: z.number().int().nonnegative().optional(), txErro: z.string().optional() }).passthrough();

const QUOTE_CACHE_MS = 10 * 60_000;

/** "11,64" | "1.234,56" | 11.64 → centavos; null se não reconhecer. */
export function parseCorreiosMoney(value: string | number | undefined): number | null {
  if (value === undefined) return null;
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? Math.round(value * 100) : null;
  const text = value.trim();
  const normalized = /,\d{1,2}$/.test(text) ? text.replace(/\./g, '').replace(',', '.') : text;
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  const [int, dec = ''] = normalized.split('.');
  return Number(int) * 100 + Number(dec.padEnd(2, '0'));
}

/** Milímetros → centímetros inteiros, sempre arredondando para cima (nunca subestima). */
const toCm = (mm: number) => Math.ceil(mm / 10);

export class CorreiosShippingProvider implements ShippingProvider {
  readonly info = { name: 'correios', mode: 'live' } as const;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;
  private token: { value: string; expiresAt: number } | null = null;
  private tokenContract: { contract: string; dr?: number } | null = null;
  private tokenPromise: Promise<string> | null = null;
  private cache = new Map<string, { at: number; result: ShippingProviderResult }>();

  constructor(private readonly config: CorreiosConfig) {
    this.baseUrl = (config.baseUrl ?? 'https://api.correios.com.br').replace(/\/+$/, '');
    this.timeoutMs = config.timeoutMs ?? 8000;
    this.fetchImpl = config.fetchImpl ?? fetch;
  }

  async quote(request: ShippingRequest): Promise<ShippingProviderResult> {
    if (!request.originCep || !request.destinationCep) {
      return { ok: false, code: 'MISSING_DATA', message: 'CEP de origem ou destino ausente.', missing: ['destinationCep'], retryable: false };
    }
    const built = this.config.standardPackage === undefined ? buildParcel(request.items) : buildParcel(request.items, this.config.standardPackage);
    if (!built.ok) return { ok: false, code: 'MISSING_DATA', message: 'Faltam peso ou medidas da embalagem.', missing: built.missing, retryable: false };
    const { parcel } = built;

    const key = JSON.stringify([request.originCep, request.destinationCep, parcel]);
    const cached = this.cache.get(key);
    if (cached && Date.now() - cached.at < QUOTE_CACHE_MS) return cached.result;

    let token: string;
    try {
      token = await this.getToken();
    } catch (error) {
      return { ok: false, code: 'UNAVAILABLE', message: error instanceof Error ? error.message : 'Falha na autenticação.', retryable: true };
    }

    const results = await Promise.all(SHIPPING_SERVICES.map(async (service): Promise<ShippingOption | 'unsupported' | 'error'> => {
      const code = this.config.serviceCodes[service.id];
      // Contrato e DR do .env têm prioridade; senão, os que o próprio token devolve para o cartão.
      const contract = this.config.contract ?? this.tokenContract?.contract;
      const dr = this.config.contract ? this.config.dr : this.tokenContract?.dr;
      const priceParams = new URLSearchParams({
        cepOrigem: request.originCep!, cepDestino: request.destinationCep!,
        psObjeto: String(Math.max(1, Math.ceil(parcel.weightGrams))), tpObjeto: '2',
        comprimento: String(toCm(parcel.lengthMm)), largura: String(toCm(parcel.widthMm)), altura: String(toCm(parcel.heightMm)),
        ...(contract ? { nuContrato: contract } : {}),
        ...(contract && dr !== undefined ? { nuDR: String(dr) } : {}),
      });
      const deadlineParams = new URLSearchParams({ cepOrigem: request.originCep!, cepDestino: request.destinationCep! });
      const [price, deadline] = await Promise.all([
        this.get(`/preco/v1/nacional/${code}?${priceParams}`, token, priceSchema),
        this.get(`/prazo/v1/nacional/${code}?${deadlineParams}`, token, deadlineSchema),
      ]);
      if (!price.ok) return price.status >= 400 && price.status < 500 ? 'unsupported' : 'error';
      if (price.data.txErro) {
        console.warn(`[frete correios] ${service.name}: ${price.data.txErro.slice(0, 120)}`);
        return 'unsupported';
      }
      const priceCents = parseCorreiosMoney(price.data.pcFinal);
      if (priceCents === null) {
        console.warn(`[frete correios] ${service.name}: resposta de preço sem valor reconhecível`);
        return 'error';
      }
      const days = deadline.ok && !deadline.data.txErro ? deadline.data.prazoEntrega : undefined;
      return {
        id: service.id, carrier: 'Correios', service: service.name, priceCents,
        estimatedDays: days !== undefined && days > 0 ? { min: days, max: days } : null,
      };
    }));

    const options = results.filter((r): r is ShippingOption => typeof r === 'object');
    let result: ShippingProviderResult;
    if (options.length) result = { ok: true, options };
    else if (results.every((r) => r === 'unsupported')) result = { ok: false, code: 'UNSUPPORTED_DESTINATION', message: 'Os Correios não atendem este trecho.', retryable: false };
    else result = { ok: false, code: 'UNAVAILABLE', message: 'Correios indisponíveis no momento.', retryable: true };

    if (result.ok || result.code === 'UNSUPPORTED_DESTINATION') this.cache.set(key, { at: Date.now(), result });
    return result;
  }

  private async getToken(): Promise<string> {
    if (this.token && this.token.expiresAt > Date.now() + 60_000) return this.token.value;
    this.tokenPromise ??= this.fetchToken().finally(() => { this.tokenPromise = null; });
    return this.tokenPromise;
  }

  private async fetchToken(): Promise<string> {
    const basic = Buffer.from(`${this.config.user}:${this.config.accessCode}`).toString('base64');
    const body = {
      numero: this.config.postingCard,
      ...(this.config.contract ? { contrato: this.config.contract } : {}),
      ...(this.config.dr !== undefined ? { dr: this.config.dr } : {}),
    };
    let response: Response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}/token/v1/autentica/cartaopostagem`, {
        method: 'POST',
        headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body), signal: AbortSignal.timeout(this.timeoutMs), redirect: 'error', cache: 'no-store',
      });
    } catch {
      throw new Error('Falha de rede ao autenticar nos Correios.');
    }
    if (!response.ok) {
      // Nunca registrar o corpo: pode ecoar dados da conta.
      console.warn(`[frete correios] autenticação recusada: HTTP ${response.status}`);
      throw new Error(`Autenticação nos Correios recusada (HTTP ${response.status}).`);
    }
    const parsed = tokenSchema.safeParse(await response.json().catch(() => null));
    if (!parsed.success) throw new Error('Resposta de autenticação dos Correios fora do formato esperado.');
    const rawExpiry = parsed.data.expiraEm;
    const hasZone = rawExpiry ? /(?:Z|[+-]\d{2}:\d{2})$/.test(rawExpiry) : false;
    const expires = rawExpiry ? Date.parse(hasZone ? rawExpiry : rawExpiry + (parsed.data.zoneOffset ?? '-03:00')) : NaN;
    const card = parsed.data.cartaoPostagem;
    this.tokenContract = card?.contrato ? { contract: card.contrato, dr: card.dr } : null;
    // Sem data de expiração reconhecível, renova em 1 h (a vigência documentada é 24 h).
    this.token = { value: parsed.data.token, expiresAt: Number.isFinite(expires) ? expires : Date.now() + 60 * 60_000 };
    return this.token.value;
  }

  private async get<T extends z.ZodTypeAny>(path: string, token: string, schema: T): Promise<{ ok: true; data: z.infer<T> } | { ok: false; status: number }> {
    try {
      const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        signal: AbortSignal.timeout(this.timeoutMs), redirect: 'error', cache: 'no-store',
      });
      if (response.status === 401) this.token = null; // token expirado: renova na próxima
      const json = await response.json().catch(() => null);
      // 200 ou 206 (algum serviço indisponível) trazem corpo; erros de negócio vêm em txErro.
      if (!response.ok && !(json && typeof json === 'object' && 'txErro' in json)) return { ok: false, status: response.status };
      const parsed = schema.safeParse(json);
      return parsed.success ? { ok: true, data: parsed.data } : { ok: false, status: 502 };
    } catch {
      return { ok: false, status: 503 };
    }
  }
}
