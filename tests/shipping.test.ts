import { describe, expect, it, vi } from 'vitest';
import { COMMERCE } from '@/config/commerce';
import { STORE } from '@/config/store';
import { isFreeShippingState, qualifiesForFreeShipping, quoteShipping, remainingForFreeShipping, shippingLabel, type ShippingRequest } from '@/lib/shipping';
import { calculateShipping, missingShippingData } from '@/lib/shipping/calculate';
import type { ShippingProvider } from '@/lib/shipping/provider';
import { FlatRateShippingProvider } from '@/lib/shipping/providers/flat-rate';
import { NotConfiguredShippingProvider } from '@/lib/shipping/providers/not-configured';
import { orderTotals, pixDiscountCents } from '@/lib/pricing';

const request = (subtotalCents: number, extra: Partial<ShippingRequest> = {}): ShippingRequest => ({ subtotalCents, destinationCep: '18200170', ...extra });
const item = { productId: 1, variantId: 1, quantity: 1, unitPriceCents: 10000, weightGrams: null, lengthMm: null, widthMm: null, heightMm: null };

describe('regra comercial de frete (R$ 300,00, Sul/Sudeste/Centro-Oeste)', () => {
  it('é grátis exatamente a partir de R$ 300,00 e não antes', () => {
    expect(COMMERCE.freeShippingThresholdCents).toBe(30000);
    expect(quoteShipping({ subtotalCents: 30000, destinationState: 'SP' })).toEqual({ status: 'free', amountCents: 0 });
    expect(quoteShipping({ subtotalCents: 100000, destinationState: 'RS' }).status).toBe('free');
    expect(quoteShipping({ subtotalCents: 29999, destinationState: 'SP' }).status).toBe('pending');
    expect(quoteShipping({ subtotalCents: 0, destinationState: 'SP' }).status).toBe('pending');
  });

  it('só as 11 UFs do Sul, Sudeste e Centro-Oeste têm frete grátis', () => {
    const free = ['PR', 'SC', 'RS', 'SP', 'RJ', 'MG', 'ES', 'MT', 'MS', 'GO', 'DF'];
    const paid = ['AC', 'AP', 'AM', 'PA', 'RO', 'RR', 'TO', 'AL', 'BA', 'CE', 'MA', 'PB', 'PE', 'PI', 'RN', 'SE'];
    expect([...COMMERCE.freeShippingStates].sort()).toEqual([...free].sort());
    for (const uf of free) expect(isFreeShippingState(uf), uf).toBe(true);
    for (const uf of paid) expect(isFreeShippingState(uf), uf).toBe(false);
    expect(isFreeShippingState(' sp ')).toBe(true);
    expect(qualifiesForFreeShipping(50000, 'BA')).toBe(false);
  });

  it('sem UF de destino não presume frete grátis', () => {
    expect(quoteShipping({ subtotalCents: 100000 }).status).toBe('pending');
    expect(qualifiesForFreeShipping(100000, undefined)).toBe(false);
  });

  it('sem tarifa configurada, o frete pago continua nulo (nada é inventado)', () => {
    expect(COMMERCE.paidShippingFeeCents).toBeNull();
    expect(quoteShipping({ subtotalCents: 1000 })).toEqual({ status: 'pending', amountCents: null });
    expect(shippingLabel({ status: 'pending', amountCents: null })).toBe('A calcular');
    expect(shippingLabel({ status: 'free', amountCents: 0 })).toBe('Grátis');
  });

  it('quanto falta para o frete grátis', () => {
    expect(remainingForFreeShipping(10000)).toBe(20000);
    expect(remainingForFreeShipping(30000)).toBe(0);
    expect(remainingForFreeShipping(50000)).toBe(0);
  });
});

describe('desconto PIX e total', () => {
  it('o desconto PIX incide só sobre os produtos, nunca sobre o frete', () => {
    const paid = { status: 'paid', amountCents: 2000 } as const;
    const totals = orderTotals(10000, 'pix', paid);
    expect(totals.discountCents).toBe(500); // 5% de 100,00, sem tocar nos 20,00 de frete
    expect(totals.totalCents).toBe(10000 - 500 + 2000);
  });

  it('o limite de frete grátis usa o subtotal ANTES do desconto PIX', () => {
    // 310,00 → PIX deixa os produtos em 294,50, abaixo de 300, mas o frete continua grátis.
    const totals = orderTotals(31000, 'pix', quoteShipping({ subtotalCents: 31000, destinationState: 'MG' }));
    expect(totals.shipping.status).toBe('free');
    expect(totals.totalCents).toBe(31000 - pixDiscountCents(31000));
    expect(totals.totalCents).toBeLessThan(30000);
  });

  it('com frete pendente o total NÃO inclui frete; cartão não tem desconto', () => {
    expect(orderTotals(10000, 'pix')).toMatchObject({ shipping: { status: 'pending' }, discountCents: 500, totalCents: 9500 });
    expect(orderTotals(10000, 'card')).toMatchObject({ discountCents: 0, totalCents: 10000 });
  });

  it('arredonda o desconto em centavos inteiros', () => {
    expect(pixDiscountCents(9999)).toBe(500);
    expect(Number.isInteger(orderTotals(12345, 'pix').totalCents)).toBe(true);
  });
});

describe('provedores de frete', () => {
  it('provedor provisório não devolve tarifa alguma', async () => {
    const result = await new NotConfiguredShippingProvider().quote();
    expect(result).toMatchObject({ ok: false, code: 'NOT_CONFIGURED' });
    expect(new NotConfiguredShippingProvider().info.mode).toBe('not_configured');
  });

  it('abaixo do limite sem tarifa: frete PENDENTE (nunca grátis, nunca inventado)', async () => {
    const calc = await calculateShipping(request(10000), new NotConfiguredShippingProvider());
    expect(calc).toMatchObject({
      quote: { status: 'pending', amountCents: null }, decidedBy: 'not-configured', pendingReason: 'NO_RATE_CONFIGURED',
      service: null, estimatedDays: null, options: [],
    });
  });

  it('a partir de R$ 300 no Sul/Sudeste/Centro-Oeste é grátis no PAC, sem consultar o provedor', async () => {
    const spy: ShippingProvider = { info: { name: 'spy', mode: 'live' }, quote: vi.fn() };
    const calc = await calculateShipping(request(30000, { destinationState: 'SP' }), spy);
    expect(calc).toMatchObject({ quote: { status: 'free', amountCents: 0 }, decidedBy: 'free-shipping-rule', pendingReason: null, serviceId: 'pac', service: 'PAC' });
    expect(calc.options.map((o) => o.id)).toEqual(['pac']);
    expect(spy.quote).not.toHaveBeenCalled();
  });

  it('frete grátis é só PAC: pedir SEDEX é recusado como indisponível', async () => {
    const calc = await calculateShipping(request(30000, { destinationState: 'SP', serviceId: 'sedex' }), new NotConfiguredShippingProvider());
    expect(calc).toMatchObject({ quote: { status: 'free' }, serviceId: 'pac', requestedServiceUnavailable: true });
  });

  it('Norte/Nordeste a partir de R$ 300 consulta o provedor e cobra o frete', async () => {
    const quote = vi.fn(async () => ({ ok: true as const, options: [{ id: 'pac', carrier: 'Correios', service: 'PAC', priceCents: 4590, estimatedDays: { min: 9, max: 9 } }] }));
    const calc = await calculateShipping(request(50000, { destinationState: 'BA', destinationCep: '40010000' }), { info: { name: 'correios', mode: 'live' }, quote });
    expect(calc).toMatchObject({ quote: { status: 'paid', amountCents: 4590 }, serviceId: 'pac' });
    expect(quote).toHaveBeenCalled();
  });

  it('o cliente escolhe a modalidade; sem escolha, usa a mais barata; escolha inexistente é sinalizada', async () => {
    const live: ShippingProvider = {
      info: { name: 'correios', mode: 'live' },
      quote: async () => ({ ok: true, options: [
        { id: 'sedex', carrier: 'Correios', service: 'SEDEX', priceCents: 6200, estimatedDays: { min: 2, max: 2 } },
        { id: 'pac', carrier: 'Correios', service: 'PAC', priceCents: 3100, estimatedDays: { min: 7, max: 7 } },
      ] }),
    };
    expect(await calculateShipping(request(10000), live)).toMatchObject({ serviceId: 'pac', quote: { amountCents: 3100 }, requestedServiceUnavailable: false });
    expect(await calculateShipping(request(10000, { serviceId: 'sedex' }), live)).toMatchObject({ serviceId: 'sedex', service: 'SEDEX', quote: { amountCents: 6200 }, estimatedDays: { min: 2, max: 2 } });
    const only: ShippingProvider = { info: { name: 'c', mode: 'live' }, quote: async () => ({ ok: true, options: [{ id: 'pac', carrier: 'Correios', service: 'PAC', priceCents: 3100, estimatedDays: null }] }) };
    expect(await calculateShipping(request(10000, { serviceId: 'sedex' }), only)).toMatchObject({ serviceId: 'pac', requestedServiceUnavailable: true });
  });

  it('com tarifa fixa real, usa o valor configurado', async () => {
    const calc = await calculateShipping(request(10000), new FlatRateShippingProvider(2590));
    expect(calc).toMatchObject({ quote: { status: 'paid', amountCents: 2590 }, decidedBy: 'flat-rate', service: 'Tarifa única', estimatedDays: null });
    expect(() => new FlatRateShippingProvider(-1)).toThrow();
    expect(() => new FlatRateShippingProvider(10.5)).toThrow();
  });

  it('com várias opções escolhe a mais barata e repassa o prazo SÓ se o provedor informar', async () => {
    const live: ShippingProvider = {
      info: { name: 'live-teste', mode: 'live' },
      quote: async () => ({ ok: true, options: [
        { id: 'a', carrier: 'X', service: 'Expressa', priceCents: 4500, estimatedDays: { min: 1, max: 2 } },
        { id: 'b', carrier: 'X', service: 'Econômica', priceCents: 2200, estimatedDays: { min: 4, max: 7 } },
        { id: 'c', carrier: 'Y', service: 'Sem valor', priceCents: null, estimatedDays: null },
      ] }),
    };
    expect(await calculateShipping(request(10000), live)).toMatchObject({
      quote: { status: 'paid', amountCents: 2200 }, service: 'Econômica', estimatedDays: { min: 4, max: 7 }, decidedBy: 'live-teste',
    });
  });

  it('provedor sem preços, com falha ou que lança erro: frete pendente com o motivo certo', async () => {
    const make = (quote: ShippingProvider['quote']): ShippingProvider => ({ info: { name: 'p', mode: 'live' }, quote });
    expect((await calculateShipping(request(1000), make(async () => ({ ok: true, options: [{ id: 'a', carrier: null, service: 's', priceCents: null, estimatedDays: null }] })))).pendingReason).toBe('NO_RATE_CONFIGURED');
    expect((await calculateShipping(request(1000), make(async () => ({ ok: false, code: 'UNAVAILABLE', message: 'x', retryable: true })))).pendingReason).toBe('PROVIDER_UNAVAILABLE');
    expect((await calculateShipping(request(1000), make(async () => ({ ok: false, code: 'UNSUPPORTED_DESTINATION', message: 'x', retryable: false })))).pendingReason).toBe('UNSUPPORTED_DESTINATION');
    expect((await calculateShipping(request(1000), make(async () => { throw new Error('rede'); })))).toMatchObject({ quote: { status: 'pending' }, pendingReason: 'PROVIDER_UNAVAILABLE' });
    const missing = await calculateShipping(request(1000), make(async () => ({ ok: false, code: 'MISSING_DATA', message: 'x', missing: ['weight'], retryable: false })));
    expect(missing).toMatchObject({ pendingReason: 'MISSING_DATA', quote: { status: 'pending' } });
    expect(missing.missingData).toContain('weight');
  });

  it('envia ao provedor o CEP de origem (da loja) e de destino normalizados', async () => {
    const quote = vi.fn(async () => ({ ok: false as const, code: 'NOT_CONFIGURED' as const, message: '', retryable: false }));
    await calculateShipping(request(1000, { destinationCep: '01310-100' }), { info: { name: 'p', mode: 'live' }, quote });
    expect(quote).toHaveBeenCalledWith(expect.objectContaining({ originCep: STORE.address.cep.replace(/\D/g, ''), destinationCep: '01310100' }));
  });

  it('lista o que falta para calcular sem inventar valores (mesma regra de pacote do provedor)', () => {
    // Com o pacote padrão do contrato, peso e medidas dos produtos não fazem falta.
    expect(missingShippingData(request(1000, { items: [item] }))).toEqual([]);
    expect(missingShippingData({ subtotalCents: 1000, items: [item] })).toEqual(['destinationCep']);
    // Sem o pacote padrão: falta a caixa da categoria (ou do produto).
    expect(missingShippingData(request(1000, { items: [item] }), null)).toEqual(['package']);
    expect(missingShippingData(request(1000, { items: [{ ...item, weightGrams: 500, lengthMm: 300, widthMm: 200, heightMm: 100 }] }), null)).toEqual([]);
  });

  it('a regra síncrona (navegador) e a do servidor com tarifa fixa dão o mesmo resultado', async () => {
    for (const subtotal of [0, 9999, 29999, 30000, 120000]) {
      for (const fee of [null, 1990]) {
        const sync = quoteShipping({ subtotalCents: subtotal, destinationState: 'SP' }, fee);
        const provider = fee === null ? new NotConfiguredShippingProvider() : new FlatRateShippingProvider(fee);
        expect((await calculateShipping(request(subtotal, { destinationState: 'SP' }), provider)).quote, `${subtotal}/${fee}`).toEqual(sync);
      }
    }
  });
});
