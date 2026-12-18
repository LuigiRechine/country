import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isValidCep, maskCep, normalizeCep } from '@/lib/shipping/cep';
import { ViaCepProvider } from '@/lib/cep/viacep';
import type { CepProvider, CepProviderResult } from '@/lib/cep/provider';
import { lookupCep, setCepProviderForTests } from '@/lib/cep/service';
import { addressSchema } from '@/lib/validation/address';

const json = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' }, ...init });

const VIACEP_OK = {
  cep: '18200-170', logradouro: 'Rua Barbosa Franco', complemento: 'lado ímpar', unidade: '', bairro: 'Centro',
  localidade: 'Itapetininga', uf: 'SP', estado: 'São Paulo', regiao: 'Sudeste', ibge: '3523206', gia: '', ddd: '15', siafi: '7019',
};

const provider = (fetchImpl: typeof fetch) => new ViaCepProvider({ baseUrl: 'https://viacep.test/ws/', timeoutMs: 500, fetchImpl });

describe('formato do CEP', () => {
  it('normaliza e aplica máscara', () => {
    expect(normalizeCep('18200-170')).toBe('18200170');
    expect(normalizeCep(' 18.200 170 99')).toBe('18200170');
    expect(maskCep('18200170')).toBe('18200-170');
    expect(maskCep('182')).toBe('182');
  });

  it('valida 8 dígitos dentro da faixa dos Correios', () => {
    for (const ok of ['18200170', '18200-170', '01001000', '99999999']) expect(isValidCep(ok)).toBe(true);
    for (const bad of ['', '1820017', '182001700', '1820017a', '00000000', '00999999', 'abcdefgh']) expect(isValidCep(bad)).toBe(false);
  });

  it('o servidor também rejeita CEP inválido no cadastro de endereço', () => {
    const base = { recipient: 'Maria Souza', street: 'Rua A', number: '1', district: 'Centro', city: 'Itapetininga', state: 'SP' };
    expect(addressSchema.safeParse({ ...base, cep: '18200-170' }).success).toBe(true);
    expect(addressSchema.safeParse({ ...base, cep: '00000-000' }).success).toBe(false);
    expect(addressSchema.safeParse({ ...base, cep: '1820' }).success).toBe(false);
  });
});

describe('provedor ViaCEP (respostas simuladas)', () => {
  it('chama o endereço oficial no formato {base}/{cep}/json/ e mapeia os campos', async () => {
    const fetchImpl = vi.fn(async () => json(VIACEP_OK)) as unknown as typeof fetch;
    const result = await provider(fetchImpl).lookup('18200170');
    expect(vi.mocked(fetchImpl).mock.calls[0][0]).toBe('https://viacep.test/ws/18200170/json/');
    expect(result).toEqual({
      status: 'found',
      address: { cep: '18200170', street: 'Rua Barbosa Franco', district: 'Centro', city: 'Itapetininga', state: 'SP', ibgeCode: '3523206' },
    });
  });

  it('CEP inexistente: erro "true" (texto, como na documentação) ou booleano', async () => {
    expect(await provider((async () => json({ erro: 'true' })) as unknown as typeof fetch).lookup('99999999')).toEqual({ status: 'not_found' });
    expect(await provider((async () => json({ erro: true })) as unknown as typeof fetch).lookup('99999999')).toEqual({ status: 'not_found' });
  });

  it('HTTP 400 vira "não encontrado"; 5xx e 429 viram "indisponível"', async () => {
    expect(await provider((async () => new Response('Bad Request', { status: 400 })) as unknown as typeof fetch).lookup('18200170')).toEqual({ status: 'not_found' });
    for (const status of [429, 500, 502, 503]) {
      expect(await provider((async () => new Response('x', { status })) as unknown as typeof fetch).lookup('18200170')).toEqual({ status: 'unavailable', reason: 'http_error' });
    }
  });

  it('campos vazios: CEP geral de município devolve cidade e UF, sem rua e bairro', async () => {
    const result = await provider((async () => json({ cep: '18150-000', logradouro: '', bairro: '', localidade: 'Ibiúna', uf: 'SP' })) as unknown as typeof fetch).lookup('18150000');
    expect(result).toMatchObject({ status: 'found', address: { street: '', district: '', city: 'Ibiúna', state: 'SP', ibgeCode: null } });
  });

  it('resposta sem cidade/UF válidas, JSON quebrado ou grande demais: indisponível, nunca sucesso', async () => {
    const cases: [string, Response][] = [
      ['sem cidade', json({ logradouro: 'Rua A', uf: 'SP' })],
      ['UF inválida', json({ localidade: 'X', uf: 'SAO' })],
      ['JSON quebrado', new Response('<html>erro</html>', { status: 200 })],
      ['grande demais', new Response('x'.repeat(30_000), { status: 200 })],
      ['formato inesperado', json([1, 2, 3])],
    ];
    for (const [name, response] of cases) {
      expect(await provider((async () => response) as unknown as typeof fetch).lookup('18200170'), name).toEqual({ status: 'unavailable', reason: 'invalid_response' });
    }
  });

  it('falha de rede e tempo esgotado são distinguidos', async () => {
    expect(await provider((async () => { throw new TypeError('fetch failed'); }) as unknown as typeof fetch).lookup('18200170')).toEqual({ status: 'unavailable', reason: 'network' });
    const slow = (async (_url: string, init?: RequestInit) =>
      new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal?.reason)))) as unknown as typeof fetch;
    expect(await provider(slow).lookup('18200170')).toEqual({ status: 'unavailable', reason: 'timeout' });
  });

  it('limpa caracteres de controle e limita tamanhos', async () => {
    const result = await provider((async () => json({ logradouro: `Rua\u0000   Longa\n${'x'.repeat(300)}`, bairro: ' Centro ', localidade: 'Itapetininga', uf: 'sp' })) as unknown as typeof fetch).lookup('18200170');
    expect(result.status).toBe('found');
    if (result.status === 'found') {
      expect(result.address.street.length).toBeLessThanOrEqual(120);
      expect(result.address.street.startsWith('Rua Longa')).toBe(true);
      expect(result.address.state).toBe('SP');
    }
  });
});

describe('serviço de consulta de CEP', () => {
  let calls: number;
  const fake = (result: CepProviderResult | (() => Promise<CepProviderResult>)): CepProvider => ({
    name: 'fake',
    lookup: async () => { calls++; return typeof result === 'function' ? result() : result; },
  });
  const found: CepProviderResult = { status: 'found', address: { cep: '18200170', street: 'Rua Barbosa Franco', district: 'Centro', city: 'Itapetininga', state: 'SP', ibgeCode: '3523206' } };

  beforeEach(() => { calls = 0; setCepProviderForTests(null); });

  it('devolve o endereço de um CEP válido, com ou sem hífen', async () => {
    setCepProviderForTests(fake(found));
    expect(await lookupCep('18200-170')).toMatchObject({ complete: true, missing: [], address: { street: 'Rua Barbosa Franco', city: 'Itapetininga' } });
    expect((await lookupCep('18200170')).address.state).toBe('SP');
  });

  it('CEP inválido é recusado no servidor, sem consultar o serviço externo', async () => {
    setCepProviderForTests(fake(found));
    for (const bad of ['', '123', '18200-17', '182001700', 'abcdefgh', '00000-000', '18200170; DROP', '../../etc']) {
      await expect(lookupCep(bad), bad).rejects.toMatchObject({ code: 'INVALID_CEP', status: 400 });
    }
    expect(calls).toBe(0);
  });

  it('CEP inexistente → 404 com mensagem que sugere preencher manualmente', async () => {
    setCepProviderForTests(fake({ status: 'not_found' }));
    await expect(lookupCep('99999999')).rejects.toMatchObject({ code: 'CEP_NOT_FOUND', status: 404, message: expect.stringContaining('manualmente') });
  });

  it('falhas do serviço viram erros padronizados (503 e 504), nunca exceções soltas', async () => {
    setCepProviderForTests(fake({ status: 'unavailable', reason: 'network' }));
    await expect(lookupCep('18200170')).rejects.toMatchObject({ code: 'CEP_SERVICE_UNAVAILABLE', status: 503 });
    setCepProviderForTests(fake({ status: 'unavailable', reason: 'timeout' }));
    await expect(lookupCep('18200170')).rejects.toMatchObject({ code: 'CEP_SERVICE_TIMEOUT', status: 504 });
    setCepProviderForTests(fake({ status: 'unavailable', reason: 'invalid_response' }));
    await expect(lookupCep('18200170')).rejects.toMatchObject({ code: 'CEP_SERVICE_UNAVAILABLE' });
  });

  it('campos vazios: informa o que o cliente precisa preencher', async () => {
    setCepProviderForTests(fake({ status: 'found', address: { cep: '18150000', street: '', district: '', city: 'Ibiúna', state: 'SP', ibgeCode: null } }));
    expect(await lookupCep('18150000')).toMatchObject({ complete: false, missing: ['street', 'district'], address: { city: 'Ibiúna' } });
  });

  it('usa cache para sucesso e para "não encontrado", mas nunca para falhas', async () => {
    setCepProviderForTests(fake(found));
    await lookupCep('18200170'); await lookupCep('18200170'); await lookupCep('18200-170');
    expect(calls).toBe(1);

    setCepProviderForTests(fake({ status: 'not_found' }));
    await lookupCep('99999999').catch(() => undefined); await lookupCep('99999999').catch(() => undefined);
    expect(calls).toBe(2); // 1 (do teste anterior, zerado ao trocar o provedor) + 1

    calls = 0;
    setCepProviderForTests(fake({ status: 'unavailable', reason: 'network' }));
    await lookupCep('18200170').catch(() => undefined); await lookupCep('18200170').catch(() => undefined);
    expect(calls).toBe(2); // falha não é guardada: a próxima tentativa consulta de novo
  });

  it('consultas simultâneas do mesmo CEP viram uma só chamada', async () => {
    setCepProviderForTests(fake(async () => { await new Promise((r) => setTimeout(r, 50)); return found; }));
    await Promise.all(Array.from({ length: 5 }, () => lookupCep('18200170')));
    expect(calls).toBe(1);
  });
});
