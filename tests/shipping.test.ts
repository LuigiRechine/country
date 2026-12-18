import { describe, expect, it, vi } from 'vitest';
import { COMMERCE } from '@/config/commerce';
import { STORE } from '@/config/store';
import { quoteShipping, remainingForFreeShipping, shippingLabel, type ShippingRequest } from '@/lib/shipping';
import { calculateShipping, missingShippingData } from '@/lib/shipping/calculate';
import type { ShippingProvider } from '@/lib/shipping/provider';
import { FlatRateShippingProvider } from '@/lib/shipping/providers/flat-rate';
import { NotConfiguredShippingProvider } from '@/lib/shipping/providers/not-configured';
import { orderTotals, pixDiscountCents } from '@/lib/pricing';

const request = (subtotalCents: number, extra: Partial<ShippingRequest> = {}): ShippingRequest => ({ subtotalCents, destinationCep: '18200170', ...extra });
const item = { productId: 1, variantId: 1, quantity: 1, unitPriceCents: 10000, weightGrams: null, lengthMm: null, widthMm: null, heightMm: null };

describe('regra comercial de frete (R$ 399,00)', () => {
  it('é grátis exatamente a partir de R$ 399,00 e não antes', () => {
    expect(COMMERCE.freeShippingThresholdCents).toBe(39900);
    expect(quoteShipping({ subtotalCents: 39900 })).toEqual({ status: 'free', amountCents: 0 });
    expect(quoteShipping({ subtotalCents: 100000 }).status).toBe('free');
    expect(quoteShipping({ subtotalCents: 39899 }).status).toBe('pending');
    expect(quoteShipping({ subtotalCents: 0 }).status).toBe('pending');
  });

  it('sem tarifa configurada, o frete pago continua nulo (nada é inventado)', () => {
    expect(COMMERCE.paidShippingFeeCents).toBeNull();
    expect(quoteShipping({ subtotalCents: 1000 })).toEqual({ status: 'pending', amountCents: null });
    expect(shippingLabel({ status: 'pending', amountCents: null })).toBe('A calcular');
    expect(shippingLabel({ status: 'free', amountCents: 0 })).toBe('Grátis');
  });

  it('quanto falta para o frete grátis', () => {
    expect(remainingForFreeShipping(10000)).toBe(29900);
    expect(remainingForFreeShipping(39900)).toBe(0);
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
    // 400,00 → PIX deixa os produtos em 380,00, abaixo de 399, mas o frete continua grátis.
    const totals = orderTotals(40000, 'pix');
    expect(totals.shipping.status).toBe('free');
    expect(totals.totalCents).toBe(40000 - pixDiscountCents(40000));
    expect(totals.totalCents).toBeLessThan(39900);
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

  it('a partir de R$ 399 é grátis sem nem consultar o provedor', async () => {
    const spy: ShippingProvider = { info: { name: 'spy', mode: 'live' }, quote: vi.fn() };
    const calc = await calculateShipping(request(39900), spy);
    expect(calc).toMatchObject({ quote: { status: 'free', amountCents: 0 }, decidedBy: 'free-shipping-rule', pendingReason: null });
    expect(spy.quote).not.toHaveBeenCalled();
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

  it('lista o que falta no catálogo (peso e dimensões) sem inventar valores', () => {
    expect(missingShippingData(request(1000, { items: [item] })).sort()).toEqual(['dimensions', 'weight']);
    expect(missingShippingData({ subtotalCents: 1000, items: [item] })).toContain('destinationCep');
    expect(missingShippingData(request(1000, { items: [{ ...item, weightGrams: 500, lengthMm: 300, widthMm: 200, heightMm: 100 }] }))).toEqual([]);
  });

  it('a regra síncrona (navegador) e a do servidor com tarifa fixa dão o mesmo resultado', async () => {
    for (const subtotal of [0, 9999, 39899, 39900, 120000]) {
      for (const fee of [null, 1990]) {
        const sync = quoteShipping({ subtotalCents: subtotal }, fee);
        const provider = fee === null ? new NotConfiguredShippingProvider() : new FlatRateShippingProvider(fee);
        expect((await calculateShipping(request(subtotal), provider)).quote, `${subtotal}/${fee}`).toEqual(sync);
      }
    }
  });
});
