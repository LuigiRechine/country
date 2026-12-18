import { AppError } from '@/lib/errors';
import { env } from '@/lib/env';
import { isValidCep, normalizeCep } from '@/lib/shipping/cep';
import type { CepAddress, CepProvider } from '@/lib/cep/provider';
import { ViaCepProvider } from '@/lib/cep/viacep';

export interface CepLookup {
  address: CepAddress;
  /** Falso quando o serviço não trouxe rua e/ou bairro (ex.: CEP geral do município). */
  complete: boolean;
  /** Campos que o cliente precisa preencher manualmente. */
  missing: ('street' | 'district')[];
}

let override: CepProvider | null = null;
let cached: CepProvider | null = null;

export function getCepProvider(): CepProvider {
  if (override) return override;
  cached ??= new ViaCepProvider({ baseUrl: env().VIACEP_BASE_URL, timeoutMs: env().CEP_TIMEOUT_MS });
  return cached;
}

/** Apenas para testes. */
export function setCepProviderForTests(provider: CepProvider | null) { override = provider; cache.clear(); inflight.clear(); }

// Cache em memória: poupa o serviço externo (que pode bloquear uso massivo) e acelera repetições.
const FOUND_TTL_MS = 24 * 60 * 60_000;
const NOT_FOUND_TTL_MS = 60 * 60_000;
const MAX_ENTRIES = 500;
const cache = new Map<string, { expires: number; value: CepLookup | null }>();
const inflight = new Map<string, Promise<CepLookup>>();

function remember(cep: string, value: CepLookup | null) {
  if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value as string);
  cache.set(cep, { expires: Date.now() + (value ? FOUND_TTL_MS : NOT_FOUND_TTL_MS), value });
}

const NOT_FOUND = () =>
  new AppError('CEP_NOT_FOUND', 'Não encontramos este CEP. Confira os números ou preencha o endereço manualmente.', 404);

export function describe(address: CepAddress): CepLookup {
  const missing: CepLookup['missing'] = [];
  if (!address.street) missing.push('street');
  if (!address.district) missing.push('district');
  return { address, complete: missing.length === 0, missing };
}

/** Valida o CEP no servidor e consulta o provedor. Nunca lança erro de rede: converte em AppError. */
export async function lookupCep(input: string): Promise<CepLookup> {
  const cep = normalizeCep(input);
  if (!isValidCep(cep) || input.replace(/[-\s.]/g, '').length !== 8) {
    throw new AppError('INVALID_CEP', 'CEP inválido. Informe 8 números.', 400);
  }

  const hit = cache.get(cep);
  if (hit && hit.expires > Date.now()) {
    if (!hit.value) throw NOT_FOUND();
    return hit.value;
  }

  const pending = inflight.get(cep);
  if (pending) return pending;

  const run = (async () => {
    const result = await getCepProvider().lookup(cep);
    if (result.status === 'found') {
      const value = describe(result.address);
      remember(cep, value);
      return value;
    }
    if (result.status === 'not_found') {
      remember(cep, null);
      throw NOT_FOUND();
    }
    if (result.reason === 'timeout') {
      throw new AppError('CEP_SERVICE_TIMEOUT', 'A consulta de CEP demorou demais. Preencha o endereço manualmente ou tente de novo.', 504);
    }
    throw new AppError('CEP_SERVICE_UNAVAILABLE', 'Não foi possível consultar o CEP agora. Preencha o endereço manualmente.', 503);
  })().finally(() => inflight.delete(cep));

  inflight.set(cep, run);
  return run;
}
