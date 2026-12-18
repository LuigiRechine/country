import { z } from 'zod';
import type { CepAddress, CepProvider, CepProviderResult } from '@/lib/cep/provider';

// https://viacep.com.br — gratuito, sem chave. Formato verificado na documentação oficial:
//  GET {base}/{cep}/json/ → 200 com os campos; CEP inexistente → { "erro": "true" };
//  formato inválido → 400. Uso massivo pode ser bloqueado: por isso há cache e limite no servidor.

const responseSchema = z.object({
  logradouro: z.string().optional(),
  bairro: z.string().optional(),
  localidade: z.string().optional(),
  uf: z.string().optional(),
  ibge: z.string().optional(),
  erro: z.union([z.boolean(), z.string()]).optional(),
});

const MAX_BODY_BYTES = 20_000;

/** Remove caracteres de controle e espaços repetidos; limita o tamanho. */
const clean = (value: string | undefined, max: number) =>
  (value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

interface ViaCepOptions {
  baseUrl?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export class ViaCepProvider implements CepProvider {
  readonly name = 'viacep';
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor({ baseUrl = 'https://viacep.com.br/ws', timeoutMs = 4000, fetchImpl = fetch }: ViaCepOptions = {}) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.timeoutMs = timeoutMs;
    this.fetchImpl = fetchImpl;
  }

  async lookup(cep: string): Promise<CepProviderResult> {
    let response: Response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}/${encodeURIComponent(cep)}/json/`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(this.timeoutMs),
        redirect: 'error',
        cache: 'no-store',
      });
    } catch (error) {
      const name = error instanceof Error ? error.name : '';
      return { status: 'unavailable', reason: name === 'TimeoutError' || name === 'AbortError' ? 'timeout' : 'network' };
    }

    if (response.status === 400 || response.status === 404) return { status: 'not_found' };
    if (!response.ok) return { status: 'unavailable', reason: 'http_error' };

    let json: unknown;
    try {
      const text = await response.text();
      if (text.length > MAX_BODY_BYTES) return { status: 'unavailable', reason: 'invalid_response' };
      json = JSON.parse(text);
    } catch (error) {
      const name = error instanceof Error ? error.name : '';
      return { status: 'unavailable', reason: name === 'TimeoutError' || name === 'AbortError' ? 'timeout' : 'invalid_response' };
    }

    const parsed = responseSchema.safeParse(json);
    if (!parsed.success) return { status: 'unavailable', reason: 'invalid_response' };
    const data = parsed.data;
    if (data.erro === true || (typeof data.erro === 'string' && data.erro.toLowerCase() === 'true')) return { status: 'not_found' };

    const state = clean(data.uf, 10).toUpperCase(); // valida antes de qualquer corte
    const city = clean(data.localidade, 80);
    // Sem cidade e UF não há o que preencher: trata como resposta inválida, não como sucesso.
    if (!/^[A-Z]{2}$/.test(state) || !city) return { status: 'unavailable', reason: 'invalid_response' };

    const address: CepAddress = {
      cep,
      street: clean(data.logradouro, 120),
      district: clean(data.bairro, 80),
      city,
      state,
      ibgeCode: /^\d{7}$/.test(data.ibge ?? '') ? (data.ibge as string) : null,
    };
    return { status: 'found', address };
  }
}
