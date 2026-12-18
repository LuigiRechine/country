import './env';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { hasTestDb, INTERNAL_TOKEN } from './env';
import { prisma } from '@/lib/db/client';
import { products } from '@/data/products';
import { addressSchema } from '@/lib/validation/address';
import { createOrderSchema, quoteOrderSchema } from '@/lib/validation/order';
import { createOrder, quoteOrder, requestHash } from '@/lib/services/order-service';
import { createAddress, sameAddress, updateAddress, listAddresses } from '@/lib/services/account-service';
import { createCartItem, cartSubtotalCents } from '@/lib/cart';
import { orderTotals } from '@/lib/pricing';
import { setShippingProviderForTests } from '@/lib/shipping/registry';
import { FlatRateShippingProvider } from '@/lib/shipping/providers/flat-rate';
import { setCepProviderForTests } from '@/lib/cep/service';
import { GET as cepGET } from '@/app/api/cep/[cep]/route';
import { GET as ordersGET } from '@/app/api/integrations/erp/orders/route';
import { ADDRESS, createTestAddress, createTestUser, resetEverythingAndSeed, resetTransactional, variantOf } from './helpers';

const price = (id: number) => variantOf(id).priceCents;
const lineOf = (productId: number, quantity = 1) => { const v = variantOf(productId); return { productId, color: v.color, size: v.size, quantity }; };
const input = (addressId: string, items = [lineOf(1)], over: Record<string, unknown> = {}) =>
  createOrderSchema.parse({ items, addressId, paymentMethod: 'PIX', idempotencyKey: `chave-${Math.random().toString(36).slice(2)}-${Date.now()}`, ...over });

// produto barato (abaixo de R$ 300) e produto caro (acima)
const CHEAP = products.filter((p) => p.preco < 300).sort((a, b) => a.preco - b.preco)[0].id;
const PRICEY = 1;

describe.skipIf(!hasTestDb)('checkout: valores, frete, endereços e CEP', () => {
  let userId: string;
  let addressId: string;

  beforeAll(resetEverythingAndSeed);
  beforeEach(async () => {
    await resetTransactional();
    setShippingProviderForTests(null);
    setCepProviderForTests(null);
    userId = (await createTestUser()).id;
    addressId = (await createTestAddress(userId, { isDefault: true })).id;
  });
  afterEach(() => { setShippingProviderForTests(null); setCepProviderForTests(null); });
  afterAll(() => prisma.$disconnect());

  describe('valores calculados pelo servidor', () => {
    it('a partir de R$ 300 (Sul/Sudeste/Centro-Oeste) o frete é grátis no PAC e o desconto PIX só incide nos produtos', async () => {
      const q = await quoteOrder({ items: [lineOf(PRICEY)], paymentMethod: 'PIX', destinationState: 'SP' });
      expect(q.subtotalCents).toBe(price(PRICEY));
      expect(q).toMatchObject({ discountCents: Math.round(price(PRICEY) * 0.05), totalIsFinal: true, remainingForFreeShippingCents: 0 });
      expect(q.shipping).toMatchObject({ quote: { status: 'free', amountCents: 0 }, decidedBy: 'free-shipping-rule', serviceId: 'pac' });
      expect(q.totalCents).toBe(price(PRICEY) - q.discountCents);
    });

    it('Norte/Nordeste não tem frete grátis, mesmo acima de R$ 300; sem UF também não', async () => {
      expect((await quoteOrder({ items: [lineOf(PRICEY)], paymentMethod: 'PIX', destinationState: 'BA' })).shipping.quote.status).toBe('pending');
      expect((await quoteOrder({ items: [lineOf(PRICEY)], paymentMethod: 'PIX' })).shipping.quote.status).toBe('pending');
    });

    it('o cliente escolhe PAC ou SEDEX e o pedido grava a modalidade, o valor e o prazo', async () => {
      setShippingProviderForTests({
        info: { name: 'correios', mode: 'live' },
        quote: async () => ({ ok: true, options: [
          { id: 'pac', carrier: 'Correios', service: 'PAC', priceCents: 3115, estimatedDays: { min: 7, max: 7 } },
          { id: 'sedex', carrier: 'Correios', service: 'SEDEX', priceCents: 6240, estimatedDays: { min: 2, max: 2 } },
        ] }),
      });
      const q = await quoteOrder({ items: [lineOf(CHEAP)], paymentMethod: 'PIX', destinationState: 'SP', shippingServiceId: 'sedex' });
      expect(q.shipping).toMatchObject({ serviceId: 'sedex', quote: { status: 'paid', amountCents: 6240 } });
      expect(q.shipping.options.map((o) => o.id)).toEqual(['pac', 'sedex']);
      const { order } = await createOrder(userId, input(addressId, [lineOf(CHEAP)], { shippingServiceId: 'sedex' }));
      expect(order).toMatchObject({ shippingStatus: 'PAID', shippingCents: 6240, shippingService: 'SEDEX', shippingProvider: 'correios', shippingDaysMin: 2, shippingDaysMax: 2 });
      expect(order.totalCents).toBe(price(CHEAP) - Math.round(price(CHEAP) * 0.05) + 6240);
    });

    it('com frete grátis, pedir SEDEX é recusado no servidor (só PAC é grátis)', async () => {
      await expect(createOrder(userId, input(addressId, [lineOf(PRICEY)], { shippingServiceId: 'sedex' }))).rejects.toMatchObject({ code: 'SHIPPING_OPTION_UNAVAILABLE' });
      const { order } = await createOrder(userId, input(addressId, [lineOf(PRICEY)], { shippingServiceId: 'pac' }));
      expect(order).toMatchObject({ shippingStatus: 'FREE', shippingService: 'PAC' });
    });

    it('abaixo de R$ 300, sem tarifa: frete a calcular, total parcial e NÃO definitivo', async () => {
      const q = await quoteOrder({ items: [lineOf(CHEAP)], paymentMethod: 'CREDIT_CARD', installments: 3 });
      expect(q.shipping.quote).toEqual({ status: 'pending', amountCents: null });
      expect(q).toMatchObject({ totalIsFinal: false, discountCents: 0, totalCents: price(CHEAP), installments: 3 });
      expect(q.remainingForFreeShippingCents).toBe(30000 - price(CHEAP));
    });

    it('o limite considera o subtotal antes do desconto PIX', async () => {
      // 310,00 em produtos → com PIX ficam 294,50 (< 300), mas o frete continua grátis
      const q = await quoteOrder({ items: [lineOf(CHEAP, Math.ceil(30000 / price(CHEAP)))], paymentMethod: 'PIX', destinationState: 'SP' });
      expect(q.subtotalCents).toBeGreaterThanOrEqual(30000);
      expect(q.shipping.quote.status).toBe('free');
    });

    it('com tarifa real configurada (provedor), cobra o frete SEM aplicar o desconto PIX sobre ele', async () => {
      setShippingProviderForTests(new FlatRateShippingProvider(2500));
      const q = await quoteOrder({ items: [lineOf(CHEAP)], paymentMethod: 'PIX' });
      expect(q.shipping.quote).toEqual({ status: 'paid', amountCents: 2500 });
      expect(q.discountCents).toBe(Math.round(price(CHEAP) * 0.05));
      expect(q.totalCents).toBe(price(CHEAP) - q.discountCents + 2500);
      expect(q.totalIsFinal).toBe(true);
    });

    it('a prévia do carrinho (navegador) e o servidor usam as mesmas regras e dão o mesmo total', async () => {
      const carts = [[lineOf(1)], [lineOf(CHEAP)], [lineOf(CHEAP, 3), lineOf(2)], [lineOf(CHEAP, 12)]];
      for (const lines of carts) {
        for (const method of ['PIX', 'CREDIT_CARD'] as const) {
          const cart = lines.map((l) => createCartItem(products.find((p) => p.id === l.productId)!, l.color, l.size, l.quantity));
          const local = orderTotals(cartSubtotalCents(cart), method === 'PIX' ? 'pix' : 'card');
          const server = await quoteOrder({ items: lines, paymentMethod: method });
          expect(server.totalCents, JSON.stringify(lines) + method).toBe(local.totalCents);
          expect(server.discountCents).toBe(local.discountCents);
          expect(server.shipping.quote).toEqual(local.shipping);
        }
      }
    });

    it('recusa item inexistente ou esgotado e forma de pagamento inválida', async () => {
      await expect(quoteOrder({ items: [{ ...lineOf(1), size: '99' }], paymentMethod: 'PIX' })).rejects.toMatchObject({ code: 'ITEM_UNAVAILABLE' });
      expect(createOrderSchema.safeParse({ ...input(addressId), paymentMethod: 'BOLETO' }).success).toBe(false);
    });
  });

  describe('o navegador não consegue manipular valores', () => {
    it('preço, desconto, frete e total enviados são descartados pela validação', () => {
      const parsed = createOrderSchema.parse({
        items: [{ ...lineOf(1), price: 1, priceCents: 1, unitPriceCents: 1 }], addressId, paymentMethod: 'PIX',
        idempotencyKey: 'chave-manipulada-12345', discountCents: 99999, shippingCents: 0, shippingStatus: 'FREE', totalCents: 1, subtotalCents: 1,
      });
      expect(Object.keys(parsed).sort()).toEqual(['addressId', 'idempotencyKey', 'items', 'paymentMethod']);
      expect(Object.keys(parsed.items[0]).sort()).toEqual(['color', 'productId', 'quantity', 'size']);
      expect(Object.keys(quoteOrderSchema.parse({ items: [lineOf(1)], paymentMethod: 'PIX', totalCents: 1, shippingCents: 0 })).sort()).toEqual(['items', 'paymentMethod']);
    });

    it('um pedido enviado com valores falsos é gravado com os valores reais do servidor', async () => {
      const forged = createOrderSchema.parse({
        items: [{ ...lineOf(CHEAP), price: 1 }], addressId, paymentMethod: 'PIX', idempotencyKey: 'chave-falsificada-123',
        shippingStatus: 'FREE', shippingCents: 0, totalCents: 1, discountCents: 1_000_000,
      });
      const { order } = await createOrder(userId, forged);
      expect(order).toMatchObject({ subtotalCents: price(CHEAP), shippingStatus: 'PENDING_QUOTE', shippingCents: null, discountCents: Math.round(price(CHEAP) * 0.05) });
      expect(order.items[0].unitPriceCents).toBe(price(CHEAP));
      expect(order.totalCents).toBe(price(CHEAP) - Math.round(price(CHEAP) * 0.05));
    });
  });

  describe('pedidos e frete', () => {
    it('frete pendente: pedido identificado como tal, sem virar frete grátis', async () => {
      const { order } = await createOrder(userId, input(addressId, [lineOf(CHEAP)]));
      expect(order).toMatchObject({
        shippingStatus: 'PENDING_QUOTE', shippingCents: null, shippingProvider: 'not-configured', shippingService: null,
        shippingDaysMin: null, shippingDaysMax: null, status: 'AWAITING_PAYMENT', paymentStatus: 'PENDING', erpStatus: 'NOT_SENT',
      });
      expect(order.totalCents).toBe(price(CHEAP) - Math.round(price(CHEAP) * 0.05));
      const events = await prisma.orderEvent.findMany({ where: { orderId: order.id }, orderBy: { id: 'asc' } });
      expect(events.map((e) => e.type)).toEqual(['ORDER_CREATED', 'SHIPPING_PENDING']);
      expect(events[1].description).toContain('confirmado pela equipe da loja');
    });

    it('frete grátis fica registrado como regra comercial; pago registra tarifa e provedor', async () => {
      const free = (await createOrder(userId, input(addressId, [lineOf(PRICEY)]))).order;
      expect(free).toMatchObject({ shippingStatus: 'FREE', shippingCents: 0, shippingProvider: 'free-shipping-rule' });
      expect(await prisma.orderEvent.count({ where: { orderId: free.id, type: 'SHIPPING_PENDING' } })).toBe(0);

      setShippingProviderForTests(new FlatRateShippingProvider(2500));
      const paid = (await createOrder(userId, input(addressId, [lineOf(CHEAP)]))).order;
      expect(paid).toMatchObject({ shippingStatus: 'PAID', shippingCents: 2500, shippingProvider: 'flat-rate', shippingService: 'Tarifa única', shippingDaysMin: null });
    });

    it('nunca marca como pago nem envia ao ERP, mesmo com frete pendente', async () => {
      const { order } = await createOrder(userId, input(addressId, [lineOf(CHEAP)]));
      expect(order.payments[0]).toMatchObject({ status: 'PENDING', provider: 'MANUAL', confirmedAt: null });
      expect(await prisma.erpOperationLog.count()).toBe(0);
    });

    it('a rota de operador lista os pedidos com frete pendente', async () => {
      await createOrder(userId, input(addressId, [lineOf(CHEAP)]));
      await createOrder(userId, input(addressId, [lineOf(PRICEY)]));
      const res = await ordersGET(new Request('http://localhost/api/integrations/erp/orders?shippingStatus=PENDING_QUOTE', { headers: { authorization: `Bearer ${INTERNAL_TOKEN}` } }));
      const json = await res.json();
      expect(json.data.total).toBe(1);
      expect(json.data.items[0]).toMatchObject({ shippingStatus: 'PENDING_QUOTE' });
    });

    it('o catálogo ainda não tem peso nem dimensões: ficam nulos (pendência documentada)', async () => {
      const withData = await prisma.product.count({ where: { OR: [{ weightGrams: { not: null } }, { lengthMm: { not: null } }, { widthMm: { not: null } }, { heightMm: { not: null } }] } });
      expect(withData).toBe(0);
    });
  });

  describe('idempotência', () => {
    it('mesma chave e mesmo conteúdo devolve o mesmo pedido; conteúdo diferente é recusado', async () => {
      const base = input(addressId, [lineOf(CHEAP)], { idempotencyKey: 'chave-fixa-1234567890' });
      const first = await createOrder(userId, base);
      const again = await createOrder(userId, { ...base });
      expect(again.duplicate).toBe(true);
      expect(again.order.id).toBe(first.order.id);

      await expect(createOrder(userId, { ...base, items: [lineOf(CHEAP, 2)] })).rejects.toMatchObject({ code: 'IDEMPOTENCY_KEY_REUSED', status: 409 });
      await expect(createOrder(userId, { ...base, paymentMethod: 'CREDIT_CARD' })).rejects.toMatchObject({ code: 'IDEMPOTENCY_KEY_REUSED' });
      const other = await createTestAddress(userId, { number: '500' });
      await expect(createOrder(userId, { ...base, addressId: other.id })).rejects.toMatchObject({ code: 'IDEMPOTENCY_KEY_REUSED' });
      expect(await prisma.order.count()).toBe(1);
    });

    it('o resumo não depende da ordem dos itens nem de linhas repetidas', () => {
      const a = input(addressId, [lineOf(1), lineOf(CHEAP, 2)], { idempotencyKey: 'chave-igual-1234567890' });
      const b = { ...a, items: [lineOf(CHEAP), lineOf(1), lineOf(CHEAP)] };
      expect(requestHash(a)).toBe(requestHash(b));
      expect(requestHash(a)).not.toBe(requestHash({ ...a, items: [lineOf(1)] }));
    });

    it('requisições simultâneas com a mesma chave geram um pedido só', async () => {
      const base = input(addressId, [lineOf(CHEAP)], { idempotencyKey: 'chave-simultanea-abcdefgh' });
      const results = await Promise.allSettled(Array.from({ length: 6 }, () => createOrder(userId, base)));
      expect(results.every((r) => r.status === 'fulfilled')).toBe(true);
      expect(await prisma.order.count()).toBe(1);
    });
  });

  describe('endereços no checkout', () => {
    const data = (over: Record<string, unknown> = {}) =>
      addressSchema.parse({ ...ADDRESS, label: 'Novo', cep: '18200-170', complement: undefined, ...over });

    it('não duplica um endereço idêntico (ignora acentos, maiúsculas e a identificação)', async () => {
      const first = await createAddress(userId, data({ street: 'Rua São João', number: '10', label: 'Casa' }));
      const again = await createAddress(userId, data({ street: 'rua sao joao', number: '10', label: 'Outro nome' }));
      expect(again.id).toBe(first.id);
      expect((await listAddresses(userId)).filter((a) => a.number === '10')).toHaveLength(1);
    });

    it('endereço diferente (número, complemento ou CEP) é um novo cadastro', async () => {
      const a = await createAddress(userId, data({ number: '10' }));
      const b = await createAddress(userId, data({ number: '11' }));
      const c = await createAddress(userId, data({ number: '10', complement: 'Apto 2' }));
      expect(new Set([a.id, b.id, c.id]).size).toBe(3);
      expect(sameAddress(data({ number: '10' }), data({ number: '10', cep: '01310-100' }))).toBe(false);
    });

    it('repetir um endereço com "padrão" marcado só atualiza o padrão', async () => {
      const first = await createAddress(userId, data({ number: '20' }));
      const second = await createAddress(userId, data({ number: '21', isDefault: true }));
      expect(second.isDefault).toBe(true);
      const again = await createAddress(userId, data({ number: '20', isDefault: true }));
      expect(again.id).toBe(first.id);
      expect((await listAddresses(userId)).filter((a) => a.isDefault).map((a) => a.id)).toEqual([first.id]);
    });

    it('endereços iguais de clientes diferentes não se misturam', async () => {
      const other = await createTestUser('outro@example.com');
      const mine = await createAddress(userId, data({ number: '30' }));
      const theirs = await createAddress(other.id, data({ number: '30' }));
      expect(theirs.id).not.toBe(mine.id);
      expect(theirs.userId).toBe(other.id);
    });

    it('não é possível comprar com endereço de outro cliente, nem editá-lo', async () => {
      const other = await createTestUser('outro@example.com');
      const foreign = await createTestAddress(other.id);
      await expect(createOrder(userId, input(foreign.id))).rejects.toMatchObject({ code: 'ADDRESS_NOT_FOUND' });
      await expect(updateAddress(userId, foreign.id, data())).rejects.toMatchObject({ code: 'ADDRESS_NOT_FOUND' });
    });

    it('o pedido guarda uma cópia do endereço usado; o endereço editado depois não o altera', async () => {
      const { order } = await createOrder(userId, input(addressId));
      await updateAddress(userId, addressId, data({ street: 'Rua Totalmente Nova', number: '999' }));
      const kept = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
      expect(kept).toMatchObject({ shipStreet: 'Rua Barbosa Franco', shipNumber: '97', shipCep: '18200170', addressId });
    });

    it('cria e edita endereço com os dados vindos do CEP e corrigidos à mão', async () => {
      const created = await createAddress(userId, data({ cep: '01310-100', street: 'Avenida Paulista', district: 'Bela Vista', city: 'São Paulo', state: 'sp', number: '1000' }));
      expect(created).toMatchObject({ cep: '01310100', state: 'SP' });
      const edited = await updateAddress(userId, created.id, data({ cep: '01310-100', street: 'Av. Paulista', district: 'Bela Vista', city: 'São Paulo', state: 'SP', number: '1000' }));
      expect(edited.street).toBe('Av. Paulista');
    });
  });

  describe('rota /api/cep/[cep]', () => {
    const call = (cep: string, ip = '203.0.113.7') =>
      cepGET(new Request(`http://localhost/api/cep/${cep}`, { headers: { 'x-forwarded-for': ip } }), { params: Promise.resolve({ cep }) });
    const found = { status: 'found' as const, address: { cep: '18200170', street: 'Rua Barbosa Franco', district: 'Centro', city: 'Itapetininga', state: 'SP', ibgeCode: '3523206' } };

    it('CEP válido: devolve o endereço e permite cache', async () => {
      setCepProviderForTests({ name: 'fake', lookup: async () => found });
      const res = await call('18200-170');
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({ ok: true, data: { cep: '18200170', street: 'Rua Barbosa Franco', district: 'Centro', city: 'Itapetininga', state: 'SP', complete: true, missing: [] } });
      expect(res.headers.get('cache-control')).toContain('public');
    });

    it('CEP inválido e inexistente têm códigos próprios e não são guardados em cache', async () => {
      setCepProviderForTests({ name: 'fake', lookup: async () => ({ status: 'not_found' }) });
      const invalid = await call('123');
      expect(invalid.status).toBe(400);
      expect((await invalid.json()).error.code).toBe('INVALID_CEP');
      const missing = await call('99999999');
      expect(missing.status).toBe(404);
      expect((await missing.json()).error.code).toBe('CEP_NOT_FOUND');
      expect(missing.headers.get('cache-control')).toBe('no-store');
    });

    it('falha ou lentidão do serviço: 503/504 com mensagem para preencher manualmente', async () => {
      setCepProviderForTests({ name: 'fake', lookup: async () => ({ status: 'unavailable', reason: 'network' }) });
      const down = await call('18200170');
      expect(down.status).toBe(503);
      expect((await down.json()).error.message).toContain('manualmente');
      setCepProviderForTests({ name: 'fake', lookup: async () => ({ status: 'unavailable', reason: 'timeout' }) });
      expect((await call('18200170')).status).toBe(504);
    });

    it('CEP geral de município: avisa o que falta preencher', async () => {
      setCepProviderForTests({ name: 'fake', lookup: async () => ({ status: 'found', address: { cep: '18150000', street: '', district: '', city: 'Ibiúna', state: 'SP', ibgeCode: null } }) });
      expect((await (await call('18150000')).json()).data).toMatchObject({ complete: false, missing: ['street', 'district'], city: 'Ibiúna' });
    });

    it('limita as consultas por IP (60 a cada 10 minutos) e não afeta outros IPs', async () => {
      setCepProviderForTests({ name: 'fake', lookup: async () => found });
      for (let i = 0; i < 60; i++) expect((await call('18200170', '198.51.100.9')).status).toBe(200);
      const blocked = await call('18200170', '198.51.100.9');
      expect(blocked.status).toBe(429);
      expect(blocked.headers.get('retry-after')).toBeTruthy();
      expect((await blocked.json()).error.code).toBe('TOO_MANY_REQUESTS');
      expect((await call('18200170', '198.51.100.10')).status).toBe(200);
    });

    it('não expõe detalhes internos em erros inesperados', async () => {
      setCepProviderForTests({ name: 'fake', lookup: async () => { throw new Error('segredo-interno'); } });
      const res = await call('18200170');
      expect(res.status).toBe(500);
      expect(JSON.stringify(await res.json())).not.toContain('segredo-interno');
    });
  });
});
