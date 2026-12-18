import { describe, expect, it, vi } from 'vitest';
import { SHIPPING_PACKAGES, STANDARD_ORDER_PACKAGE } from '@/config/shipping-packages';
import type { ShippingItem, ShippingRequest } from '@/lib/shipping';
import { buildParcel } from '@/lib/shipping/parcel';
import { CorreiosShippingProvider, parseCorreiosMoney, type CorreiosConfig } from '@/lib/shipping/providers/correios';

const boxed = (over: Partial<ShippingItem> = {}): ShippingItem => ({
  productId: 1, variantId: 1, quantity: 1, unitPriceCents: 10000, category: 'Botas',
  weightGrams: 1500, lengthMm: 350, widthMm: 250, heightMm: 130, ...over,
});
const request = (over: Partial<ShippingRequest> = {}): ShippingRequest => ({
  subtotalCents: 10000, originCep: '18200170', destinationCep: '40010000', destinationState: 'BA', items: [boxed()], ...over,
});
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function fakeCorreios(handlers: { token?: () => Response; price?: (code: string, q: URLSearchParams) => Response; prazo?: (code: string) => Response } = {}) {
  return vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    void init;
    const url = new URL(String(input));
    if (url.pathname === '/token/v1/autentica/cartaopostagem') return handlers.token?.() ?? json(201, { token: 'token-de-teste-123456', expiraEm: new Date(Date.now() + 86_400_000).toISOString() });
    const [, kind, , , code] = url.pathname.split('/');
    if (kind === 'preco') return handlers.price?.(code, url.searchParams) ?? json(200, { coProduto: code, pcFinal: code === '03220' ? '62,40' : '31,15' });
    if (kind === 'prazo') return handlers.prazo?.(code) ?? json(200, { coProduto: code, prazoEntrega: code === '03220' ? 2 : 7 });
    return json(404, {});
  });
}

const config = (fetchImpl: typeof fetch, over: Partial<CorreiosConfig> = {}): CorreiosConfig => ({
  user: 'usuario', accessCode: 'codigo-de-acesso', postingCard: '0067599079', baseUrl: 'https://api.exemplo.test',
  serviceCodes: { pac: '03298', sedex: '03220' }, standardPackage: null, fetchImpl, ...over,
});

describe('pacote padrão do contrato (todo pedido)', () => {
  it('usa sempre 300 g e 100 × 100 × 50 mm, qualquer que seja o conteúdo', () => {
    expect(STANDARD_ORDER_PACKAGE).toEqual({ weightGrams: 300, lengthMm: 100, widthMm: 100, heightMm: 50 });
    const standard = { ok: true, parcel: { weightGrams: 300, lengthMm: 100, widthMm: 100, heightMm: 50 } };
    expect(buildParcel([boxed()])).toEqual(standard);
    expect(buildParcel([boxed({ quantity: 3 }), boxed({ productId: 2, category: 'Cintos' })])).toEqual(standard);
    expect(buildParcel([boxed({ weightGrams: null, lengthMm: null, widthMm: null, heightMm: null, category: null })])).toEqual(standard);
    expect(buildParcel([])).toEqual({ ok: false, missing: ['items'] });
  });

  it('o provedor envia o pacote padrão aos Correios (300 g, 10 × 10 × 5 cm)', async () => {
    const fetchImpl = fakeCorreios();
    const result = await new CorreiosShippingProvider(config(fetchImpl, { standardPackage: undefined })).quote(request({ items: [boxed({ quantity: 4 })] }));
    expect(result.ok).toBe(true);
    const q = new URL(String(fetchImpl.mock.calls.find((c) => String(c[0]).includes('/preco/'))![0])).searchParams;
    expect([q.get('psObjeto'), q.get('comprimento'), q.get('largura'), q.get('altura')]).toEqual(['300', '10', '10', '5']);
  });
});

describe('reserva sem pacote padrão (tudo numa caixa só)', () => {
  it('soma os pesos e usa a maior caixa por volume', () => {
    const result = buildParcel([
      boxed({ quantity: 2 }),
      boxed({ productId: 2, category: 'Cintos', weightGrams: 300, lengthMm: 300, widthMm: 120, heightMm: 60 }),
    ], null);
    expect(result).toEqual({ ok: true, parcel: { weightGrams: 3300, lengthMm: 350, widthMm: 250, heightMm: 130 } });
  });

  it('sem medidas próprias usa a caixa da categoria; sem caixa informada, NÃO estima', () => {
    const noOwn = { weightGrams: null, lengthMm: null, widthMm: null, heightMm: null };
    expect(SHIPPING_PACKAGES.Botas).toBeNull(); // ainda não informado pela loja
    expect(buildParcel([boxed({ ...noOwn })], null)).toEqual({ ok: false, missing: ['package:Botas'] });
    expect(buildParcel([boxed({ ...noOwn, category: null })], null)).toEqual({ ok: false, missing: ['package'] });
    expect(buildParcel([], null)).toEqual({ ok: false, missing: ['items'] });
  });
});

describe('valores dos Correios', () => {
  it('converte o preço em centavos sem arredondar errado', () => {
    expect(parseCorreiosMoney('31,15')).toBe(3115);
    expect(parseCorreiosMoney('1.234,56')).toBe(123456);
    expect(parseCorreiosMoney('62.4')).toBe(6240);
    expect(parseCorreiosMoney(19.9)).toBe(1990);
    expect(parseCorreiosMoney('R$ 10')).toBeNull();
    expect(parseCorreiosMoney('')).toBeNull();
    expect(parseCorreiosMoney(undefined)).toBeNull();
    expect(parseCorreiosMoney(-1)).toBeNull();
  });
});

describe('provedor Correios', () => {
  it('devolve PAC e SEDEX com preço e prazo, e envia peso em g e medidas em cm', async () => {
    const fetchImpl = fakeCorreios();
    const result = await new CorreiosShippingProvider(config(fetchImpl)).quote(request());
    expect(result).toEqual({ ok: true, options: [
      { id: 'pac', carrier: 'Correios', service: 'PAC', priceCents: 3115, estimatedDays: { min: 7, max: 7 } },
      { id: 'sedex', carrier: 'Correios', service: 'SEDEX', priceCents: 6240, estimatedDays: { min: 2, max: 2 } },
    ] });
    const priceUrl = new URL(String(fetchImpl.mock.calls.find((c) => String(c[0]).includes('/preco/'))![0]));
    expect(Object.fromEntries(priceUrl.searchParams)).toMatchObject({
      cepOrigem: '18200170', cepDestino: '40010000', psObjeto: '1500', tpObjeto: '2', comprimento: '35', largura: '25', altura: '13',
    });
  });

  it('autentica com Basic e usa o token (Bearer) nas consultas; o token é reaproveitado', async () => {
    const fetchImpl = fakeCorreios();
    const provider = new CorreiosShippingProvider(config(fetchImpl));
    await provider.quote(request());
    await provider.quote(request({ destinationCep: '69005000' }));
    const tokenCalls = fetchImpl.mock.calls.filter((c) => String(c[0]).includes('/token/'));
    expect(tokenCalls).toHaveLength(1);
    const init = tokenCalls[0][1] as RequestInit;
    expect((init.headers as Record<string, string>).Authorization).toBe(`Basic ${Buffer.from('usuario:codigo-de-acesso').toString('base64')}`);
    expect(JSON.parse(String(init.body))).toEqual({ numero: '0067599079' });
    const priceInit = fetchImpl.mock.calls.find((c) => String(c[0]).includes('/preco/'))![1] as RequestInit;
    expect((priceInit.headers as Record<string, string>).Authorization).toBe('Bearer token-de-teste-123456');
  });

  it('repete a mesma cotação do cache, sem nova chamada', async () => {
    const fetchImpl = fakeCorreios();
    const provider = new CorreiosShippingProvider(config(fetchImpl));
    await provider.quote(request());
    const calls = fetchImpl.mock.calls.length;
    await provider.quote(request());
    expect(fetchImpl.mock.calls.length).toBe(calls);
  });

  it('autenticação recusada ou rede fora: indisponível (frete fica a calcular)', async () => {
    const refused = await new CorreiosShippingProvider(config(fakeCorreios({ token: () => json(401, { msgs: ['x'] }) }))).quote(request());
    expect(refused).toMatchObject({ ok: false, code: 'UNAVAILABLE', retryable: true });
    const down = await new CorreiosShippingProvider(config(vi.fn(async () => { throw new Error('rede'); }))).quote(request());
    expect(down).toMatchObject({ ok: false, code: 'UNAVAILABLE' });
  });

  it('preço sem valor reconhecível NÃO vira frete: indisponível', async () => {
    const result = await new CorreiosShippingProvider(config(fakeCorreios({ price: () => json(200, { outroCampo: '10,00' }) }))).quote(request());
    expect(result).toMatchObject({ ok: false, code: 'UNAVAILABLE' });
  });

  it('erro de negócio em todos os serviços: destino não atendido', async () => {
    const result = await new CorreiosShippingProvider(config(fakeCorreios({ price: () => json(400, { txErro: 'CEP de destino não atendido' }) }))).quote(request());
    expect(result).toMatchObject({ ok: false, code: 'UNSUPPORTED_DESTINATION' });
  });

  it('se só o SEDEX falhar, oferece só o PAC; prazo ausente fica nulo', async () => {
    const fetchImpl = fakeCorreios({
      price: (code) => (code === '03220' ? json(200, { txErro: 'Serviço indisponível' }) : json(200, { pcFinal: '31,15' })),
      prazo: () => json(500, {}),
    });
    expect(await new CorreiosShippingProvider(config(fetchImpl)).quote(request())).toEqual({
      ok: true, options: [{ id: 'pac', carrier: 'Correios', service: 'PAC', priceCents: 3115, estimatedDays: null }],
    });
  });

  it('sem caixa da categoria não chama os Correios', async () => {
    const fetchImpl = fakeCorreios();
    const result = await new CorreiosShippingProvider(config(fetchImpl)).quote(request({ items: [boxed({ weightGrams: null })] }));
    expect(result).toMatchObject({ ok: false, code: 'MISSING_DATA', missing: ['package:Botas'] });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('envia contrato e DR quando configurados', async () => {
    const fetchImpl = fakeCorreios();
    await new CorreiosShippingProvider(config(fetchImpl, { contract: '9912345678', dr: 72 })).quote(request());
    const token = JSON.parse(String((fetchImpl.mock.calls.find((c) => String(c[0]).includes('/token/'))![1] as RequestInit).body));
    expect(token).toEqual({ numero: '0067599079', contrato: '9912345678', dr: 72 });
    const priceUrl = new URL(String(fetchImpl.mock.calls.find((c) => String(c[0]).includes('/preco/'))![0]));
    expect(priceUrl.searchParams.get('nuContrato')).toBe('9912345678');
    expect(priceUrl.searchParams.get('nuDR')).toBe('72');
  });

  it('sem contrato no .env, usa o contrato e a DR que o token devolve (formato real)', async () => {
    const fetchImpl = fakeCorreios({
      token: () => json(201, {
        ambiente: 'PRODUCAO', expiraEm: '2099-12-19T12:00:00', zoneOffset: '-03:00', token: 'token-de-teste-123456',
        cartaoPostagem: { contrato: '9912345678', numero: '0067599079', dr: 74, api: [34, 35] },
      }),
    });
    const result = await new CorreiosShippingProvider(config(fetchImpl)).quote(request());
    expect(result.ok).toBe(true);
    const priceUrl = new URL(String(fetchImpl.mock.calls.find((c) => String(c[0]).includes('/preco/'))![0]));
    expect(priceUrl.searchParams.get('nuContrato')).toBe('9912345678');
    expect(priceUrl.searchParams.get('nuDR')).toBe('74');
  });

  it('interpreta a validade do token sem fuso usando o zoneOffset (renova só depois de expirar)', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-18T15:00:00Z'), toFake: ['Date'] });
    try {
      // 13:00 em -03:00 = 16:00Z: válido por 1 h a partir das 15:00Z.
      const fetchImpl = fakeCorreios({ token: () => json(201, { token: 'token-de-teste-123456', expiraEm: '2026-12-18T13:00:00', zoneOffset: '-03:00' }) });
      const provider = new CorreiosShippingProvider(config(fetchImpl));
      await provider.quote(request());
      await provider.quote(request({ destinationCep: '01310100', destinationState: 'SP' }));
      expect(fetchImpl.mock.calls.filter((c) => String(c[0]).includes('/token/'))).toHaveLength(1);
      vi.setSystemTime(new Date('2026-12-18T16:30:00Z'));
      await provider.quote(request({ destinationCep: '20040002', destinationState: 'RJ' }));
      expect(fetchImpl.mock.calls.filter((c) => String(c[0]).includes('/token/'))).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
