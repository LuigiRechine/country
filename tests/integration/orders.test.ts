import './env';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { hasTestDb } from './env';
import { prisma } from '@/lib/db/client';
import { createOrderSchema } from '@/lib/validation/order';
import { createOrder, findOrderForUser, generateOrderCode, listOrdersForUser } from '@/lib/services/order-service';
import { applyPaymentUpdate } from '@/lib/services/payment-service';
import { ORDER_STATUS_LABEL } from '@/lib/order-status';
import { approvePayment, createTestAddress, createTestUser, placeOrder, resetEverythingAndSeed, resetTransactional, variantOf } from './helpers';

describe.skipIf(!hasTestDb)('pedidos e pagamentos', () => {
  let userId: string;
  let addressId: string;

  beforeAll(resetEverythingAndSeed);
  beforeEach(async () => {
    await resetTransactional();
    userId = (await createTestUser()).id;
    addressId = (await createTestAddress(userId, { isDefault: true })).id;
  });
  afterAll(() => prisma.$disconnect());

  it('registra o pedido com preços do banco, desconto PIX e cópia do endereço', async () => {
    const { order, duplicate } = await placeOrder(userId, addressId, { productId: 1, quantity: 1, method: 'PIX' });
    expect(duplicate).toBe(false);
    expect(order.code).toMatch(/^EC-[A-HJKMNP-TV-Z2-9]{8}$/);
    // Bota R$ 549,90 → desconto PIX de 5% = R$ 27,50 (arredondado); frete grátis (a partir de R$ 300, endereço em SP).
    expect(order).toMatchObject({
      subtotalCents: 54990, discountCents: 2750, shippingStatus: 'FREE', shippingCents: 0, totalCents: 52240,
      paymentMethod: 'PIX', installments: null,
      customerName: 'Cliente Teste', customerEmail: 'cliente@example.com',
      shipRecipient: 'Cliente Teste', shipCep: '18200170', shipCity: 'Itapetininga', shipState: 'SP',
    });
    expect(order.items).toHaveLength(1);
    expect(order.items[0]).toMatchObject({ productName: 'Bota Texana Masculina Couro', brandName: 'Bota Gringa', unitPriceCents: 54990, quantity: 1, totalCents: 54990, sku: expect.stringMatching(/^EC000001-/) });
  });

  it('três status separados: criar o pedido NÃO o paga nem o envia ao ERP', async () => {
    const { order } = await placeOrder(userId, addressId);
    expect(order.status).toBe('AWAITING_PAYMENT');
    expect(order.paymentStatus).toBe('PENDING');
    expect(order.erpStatus).toBe('NOT_SENT');
    expect(order.erpOrderId).toBeNull();
    expect(order.payments).toHaveLength(1);
    expect(order.payments[0]).toMatchObject({ provider: 'MANUAL', status: 'PENDING', method: 'PIX', amountCents: order.totalCents, confirmedAt: null, gatewayTransactionId: null });
    expect(ORDER_STATUS_LABEL[order.status]).toBe('Aguardando pagamento');
  });

  it('abaixo de R$ 300 o frete fica pendente (valor ainda não definido) e não entra no total', async () => {
    const { order } = await placeOrder(userId, addressId, { productId: 4, method: 'CREDIT_CARD' }); // produto de menor valor
    const price = variantOf(4).priceCents;
    expect(price).toBeLessThan(30000);
    expect(order).toMatchObject({ shippingStatus: 'PENDING_QUOTE', shippingCents: null, discountCents: 0, totalCents: price, paymentMethod: 'CREDIT_CARD' });
  });

  it('cartão guarda as parcelas escolhidas (até 10x) e PIX não tem parcelas', async () => {
    const v = variantOf(1);
    const base = { items: [{ productId: 1, color: v.color, size: v.size, quantity: 1 }], addressId, paymentMethod: 'CREDIT_CARD' as const };
    const { order } = await createOrder(userId, createOrderSchema.parse({ ...base, installments: 10, idempotencyKey: 'chave-de-teste-parcelas-10' }));
    expect(order.installments).toBe(10);
    expect(createOrderSchema.safeParse({ ...base, installments: 11, idempotencyKey: 'chave-de-teste-parcelas-11' }).success).toBe(false);
    expect(createOrderSchema.safeParse({ ...base, paymentMethod: 'BOLETO', idempotencyKey: 'chave-de-teste-boleto-00' }).success).toBe(false);
  });

  it('o preço enviado pelo navegador é ignorado; mudar o preço depois não altera pedidos antigos', async () => {
    const parsed = createOrderSchema.parse({
      items: [{ productId: 1, color: variantOf(1).color, size: variantOf(1).size, quantity: 1, price: 1, priceCents: 1 }],
      addressId, paymentMethod: 'PIX', idempotencyKey: 'chave-preco-adulterado-1',
    });
    expect(parsed.items[0]).not.toHaveProperty('price');
    const { order } = await createOrder(userId, parsed);
    expect(order.items[0].unitPriceCents).toBe(54990);

    await prisma.product.update({ where: { id: 1 }, data: { priceCents: 99999 } });
    const reloaded = await findOrderForUser(userId, order.code);
    expect(reloaded?.items[0].unitPriceCents).toBe(54990);
    expect(reloaded?.totalCents).toBe(52240);
    await prisma.product.update({ where: { id: 1 }, data: { priceCents: 54990 } });
  });

  it('não duplica pedidos em tentativas repetidas (mesma chave de idempotência)', async () => {
    const first = await placeOrder(userId, addressId, { key: 'chave-repetida-123456' });
    const again = await placeOrder(userId, addressId, { key: 'chave-repetida-123456' });
    expect(again.duplicate).toBe(true);
    expect(again.order.id).toBe(first.order.id);
    expect(await prisma.order.count()).toBe(1);
    expect(await prisma.payment.count()).toBe(1);
    expect(await prisma.orderItem.count()).toBe(1);
  });

  it('não duplica nem em requisições simultâneas', async () => {
    const results = await Promise.all(Array.from({ length: 6 }, () => placeOrder(userId, addressId, { key: 'chave-simultanea-12345' })));
    expect(new Set(results.map((r) => r.order.id)).size).toBe(1);
    expect(results.filter((r) => !r.duplicate)).toHaveLength(1);
    expect(await prisma.order.count()).toBe(1);
  });

  it('chaves iguais de clientes diferentes são pedidos diferentes', async () => {
    const other = await createTestUser('outro@example.com');
    const otherAddress = await createTestAddress(other.id);
    const a = await placeOrder(userId, addressId, { key: 'mesma-chave-12345678' });
    const b = await placeOrder(other.id, otherAddress.id, { key: 'mesma-chave-12345678' });
    expect(a.order.id).not.toBe(b.order.id);
  });

  it('recusa endereço de outro cliente, item inexistente e item esgotado', async () => {
    const other = await createTestUser('outro@example.com');
    const foreign = await createTestAddress(other.id);
    await expect(placeOrder(userId, foreign.id)).rejects.toMatchObject({ code: 'ADDRESS_NOT_FOUND' });

    const v = variantOf(1);
    await expect(createOrder(userId, createOrderSchema.parse({ items: [{ productId: 1, color: v.color, size: '99', quantity: 1 }], addressId, paymentMethod: 'PIX', idempotencyKey: 'chave-item-inexistente' })))
      .rejects.toMatchObject({ code: 'ITEM_UNAVAILABLE', status: 422 });

    await prisma.productVariant.updateMany({ where: { productId: 1, color: v.color, size: v.size }, data: { availability: 'OUT_OF_STOCK' } });
    await expect(placeOrder(userId, addressId)).rejects.toMatchObject({ code: 'ITEM_UNAVAILABLE' });
    await prisma.productVariant.updateMany({ where: { productId: 1 }, data: { availability: 'UNKNOWN' } });
    await expect(placeOrder(userId, addressId)).resolves.toBeTruthy(); // UNKNOWN (ERP ainda não informou) continua vendável
    expect(await prisma.order.count()).toBe(1); // nenhum pedido parcial foi gravado pelas recusas
  });

  it('registra movimentações informativas sem alterar o estoque do ERP', async () => {
    const v = variantOf(1);
    await prisma.productVariant.updateMany({ where: { productId: 1, color: v.color, size: v.size }, data: { erpQuantity: 5, availability: 'IN_STOCK' } });
    const { order } = await placeOrder(userId, addressId, { quantity: 2 });
    const movements = await prisma.stockMovement.findMany({ where: { orderId: order.id } });
    expect(movements).toHaveLength(1);
    expect(movements[0]).toMatchObject({ kind: 'SITE_ORDER_PLACED', source: 'SITE', quantity: 2, appliedToSnapshot: false });
    const variant = await prisma.productVariant.findFirstOrThrow({ where: { productId: 1, color: v.color, size: v.size } });
    expect(variant.erpQuantity).toBe(5); // inalterado: o ERP é a fonte oficial
    expect(variant.availability).toBe('IN_STOCK');
  });

  it('relaciona pedido, itens, produtos, variações e pagamentos', async () => {
    const { order } = await placeOrder(userId, addressId, { productId: 2, quantity: 3 });
    const full = await prisma.order.findUniqueOrThrow({
      where: { id: order.id },
      include: { user: true, address: true, items: { include: { product: { include: { brand: true } }, variant: true } }, payments: true, events: true, movements: true },
    });
    expect(full.user.id).toBe(userId);
    expect(full.address?.id).toBe(addressId);
    expect(full.items[0].product?.brand.name).toBe('Stetson');
    expect(full.items[0].variant?.sku).toBe(full.items[0].sku);
    expect(full.items[0].quantity).toBe(3);
    expect(full.payments[0].orderId).toBe(order.id);
    expect(full.events[0]).toMatchObject({ type: 'ORDER_CREATED', source: 'CUSTOMER', toStatus: 'AWAITING_PAYMENT' });
    expect(full.movements).toHaveLength(1);
  });

  it('lista só os pedidos do próprio cliente', async () => {
    const other = await createTestUser('outro@example.com');
    const otherAddress = await createTestAddress(other.id);
    const mine = await placeOrder(userId, addressId);
    const theirs = await placeOrder(other.id, otherAddress.id);
    expect((await listOrdersForUser(userId)).map((o) => o.id)).toEqual([mine.order.id]);
    expect(await findOrderForUser(userId, theirs.order.code)).toBeNull();
  });

  it('o endereço do pedido é uma cópia: editar ou apagar o cadastro não o altera', async () => {
    const { order } = await placeOrder(userId, addressId);
    await prisma.address.update({ where: { id: addressId }, data: { street: 'Rua Nova' } });
    expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).shipStreet).toBe('Rua Barbosa Franco');
    await prisma.address.delete({ where: { id: addressId } });
    const kept = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(kept.addressId).toBeNull();
    expect(kept.shipStreet).toBe('Rua Barbosa Franco');
  });

  it('códigos de pedido não são sequenciais e usam alfabeto sem caracteres ambíguos', () => {
    const codes = new Set(Array.from({ length: 200 }, generateOrderCode));
    expect(codes.size).toBe(200);
    for (const c of codes) expect(c).toMatch(/^EC-[ABCDEFGHJKMNPQRSTVWXYZ23456789]{8}$/);
  });

  describe('confirmação de pagamento (futuros webhooks)', () => {
    it('só o pagamento APROVADO confirma o pedido', async () => {
      const { order } = await placeOrder(userId, addressId);
      await applyPaymentUpdate({ provider: 'MERCADO_PAGO', eventId: 'evt-pendente-0001', eventType: 'payment.updated', orderCode: order.code, status: 'IN_PROCESS' });
      expect(await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).toMatchObject({ status: 'AWAITING_PAYMENT', paymentStatus: 'IN_PROCESS' });

      await applyPaymentUpdate({ provider: 'MERCADO_PAGO', eventId: 'evt-recusado-0001', eventType: 'payment.updated', orderCode: order.code, status: 'REJECTED' });
      expect(await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).toMatchObject({ status: 'AWAITING_PAYMENT', paymentStatus: 'REJECTED' });

      await approvePayment(order.code);
      const paid = await prisma.order.findUniqueOrThrow({ where: { id: order.id }, include: { payments: true, events: true } });
      expect(paid).toMatchObject({ status: 'CONFIRMED', paymentStatus: 'APPROVED', erpStatus: 'NOT_SENT' });
      expect(paid.payments[0]).toMatchObject({ status: 'APPROVED', provider: 'MERCADO_PAGO', gatewayTransactionId: `tx-${order.code}` });
      expect(paid.payments[0].confirmedAt).toBeInstanceOf(Date);
      expect(paid.events.some((e) => e.toStatus === 'CONFIRMED')).toBe(true);
    });

    it('processa cada notificação uma única vez', async () => {
      const { order } = await placeOrder(userId, addressId);
      const event = { provider: 'MERCADO_PAGO' as const, eventId: 'evt-unico-0001', eventType: 'payment.updated', orderCode: order.code, status: 'APPROVED' as const, gatewayTransactionId: 'tx-1' };
      expect(await applyPaymentUpdate(event)).toMatchObject({ applied: true, duplicate: false });
      expect(await applyPaymentUpdate(event)).toMatchObject({ applied: false, duplicate: true });
      expect(await prisma.paymentWebhookEvent.count()).toBe(1);
      expect(await prisma.orderEvent.count({ where: { orderId: order.id, type: 'PAYMENT_STATUS' } })).toBe(1);
    });

    it('guarda o evento mesmo quando o pedido não existe', async () => {
      await expect(applyPaymentUpdate({ provider: 'MERCADO_PAGO', eventId: 'evt-orfao-00001', eventType: 'payment.updated', orderCode: 'EC-NAOEXISTE', status: 'APPROVED' }))
        .rejects.toMatchObject({ code: 'ORDER_NOT_FOUND' });
      expect(await prisma.paymentWebhookEvent.findFirstOrThrow()).toMatchObject({ eventId: 'evt-orfao-00001', processingError: 'ORDER_NOT_FOUND' });
    });

    it('o id da transação do gateway é único por provedor', async () => {
      const a = await placeOrder(userId, addressId);
      const b = await placeOrder(userId, addressId);
      await prisma.payment.update({ where: { id: a.order.payments[0].id }, data: { provider: 'MERCADO_PAGO', gatewayTransactionId: 'tx-dup' } });
      await expect(prisma.payment.update({ where: { id: b.order.payments[0].id }, data: { provider: 'MERCADO_PAGO', gatewayTransactionId: 'tx-dup' } })).rejects.toBeTruthy();
    });
  });
});
