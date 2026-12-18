import './env';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { hasTestDb } from './env';
import { prisma } from '@/lib/db/client';
import type { ErpAdapter } from '@/lib/erp/adapter';
import { NotConnectedErpAdapter } from '@/lib/erp/adapters/not-connected';
import { erpOk, type ErpOrderPayload } from '@/lib/erp/contracts';
import { setErpAdapterForTests } from '@/lib/erp';
import { isAdmin } from '@/lib/auth/dal';
import {
  adminOrderActions, cancelOrderByAdmin, countAdminOrderViews, getAdminOrder, listAdminOrders, resendOrderToErp, validateOrder,
} from '@/lib/services/admin-order-service';
import { recordPaymentReview } from '@/lib/services/payment-service';
import { approvePayment, createTestAddress, createTestUser, placeOrder, resetEverythingAndSeed, resetTransactional } from './helpers';

/** Sistema da loja de mentira (só nos testes), que aceita os pedidos. */
class FakeStoreSystem implements ErpAdapter {
  readonly info: ErpAdapter['info'] = { name: 'fake-live', mode: 'live' };
  private readonly offline = new NotConnectedErpAdapter();
  created: ErpOrderPayload[] = [];
  cancelled: string[] = [];
  listProducts: ErpAdapter['listProducts'] = (q, ctx) => this.offline.listProducts(q, ctx);
  getStock: ErpAdapter['getStock'] = (q, ctx) => this.offline.getStock(q, ctx);
  parseInbound: ErpAdapter['parseInbound'] = (raw) => this.offline.parseInbound(raw);
  async createOrder(payload: ErpOrderPayload) { this.created.push(payload); return erpOk({ erpOrderId: `ERP-${payload.orderCode}` }); }
  async getOrder(erpOrderId: string) { return erpOk({ erpOrderId, erpStatus: 'ok', mappedStatus: 'PROCESSING' as const }); }
  async updateOrder() { return erpOk({ updated: true }); }
  async cancelOrder(c: { orderCode: string }) { this.cancelled.push(c.orderCode); return erpOk({ cancelled: true }); }
}

const ADMIN = { id: 'admin-teste', name: 'Lojista Teste' };

describe('papel de administrador', () => {
  it('só ADMIN passa; cliente, visitante e valores estranhos não', () => {
    expect(isAdmin({ role: 'ADMIN' })).toBe(true);
    expect(isAdmin({ role: 'CUSTOMER' })).toBe(false);
    expect(isAdmin(null)).toBe(false);
    expect(isAdmin(undefined)).toBe(false);
    expect(isAdmin({ role: 'admin' as never })).toBe(false);
  });
});

describe.skipIf(!hasTestDb)('painel da loja: pedidos', () => {
  let userId: string;
  let addressId: string;

  beforeAll(resetEverythingAndSeed);
  beforeEach(async () => {
    await resetTransactional();
    setErpAdapterForTests(null);
    userId = (await createTestUser()).id;
    addressId = (await createTestAddress(userId, { isDefault: true })).id;
  });
  afterEach(() => setErpAdapterForTests(null));
  afterAll(() => prisma.$disconnect());

  const paidOrder = async () => {
    const { order } = await placeOrder(userId, addressId, { quantity: 2 });
    await approvePayment(order.code);
    return order;
  };

  describe('validação da venda', () => {
    it('pedido sem pagamento aprovado não pode ser validado', async () => {
      const { order } = await placeOrder(userId, addressId);
      await expect(validateOrder(order.code, ADMIN)).rejects.toMatchObject({ code: 'PAYMENT_NOT_APPROVED' });
      expect((await getAdminOrder(order.code))!.status).toBe('AWAITING_PAYMENT');
    });

    it('sistema da loja não conectado: valida, registra quem validou e deixa o envio pendente', async () => {
      const order = await paidOrder();
      const outcome = await validateOrder(order.code, ADMIN);
      expect(outcome.erp.result).toBe('not_connected');
      const fresh = (await getAdminOrder(order.code))!;
      expect(fresh.status).toBe('PROCESSING');
      expect(fresh.erpStatus).toBe('NOT_SENT');
      const validated = fresh.events.filter((e) => e.type === 'ORDER_VALIDATED');
      expect(validated).toHaveLength(1);
      expect(validated[0]).toMatchObject({ fromStatus: 'CONFIRMED', toStatus: 'PROCESSING' });
      expect(validated[0].description).toContain('Lojista Teste');
      expect(adminOrderActions(fresh)).toMatchObject({ canValidate: false, canResend: true });
    });

    it('sistema da loja conectado: envia com o pagamento aprovado e a modalidade de envio', async () => {
      const store = new FakeStoreSystem();
      setErpAdapterForTests(store);
      const order = await paidOrder();
      const outcome = await validateOrder(order.code, ADMIN);
      expect(outcome.erp.result).toBe('sent');
      expect((await getAdminOrder(order.code))!).toMatchObject({ status: 'PROCESSING', erpStatus: 'SENT', erpOrderId: `ERP-${order.code}` });
      expect(store.created).toHaveLength(1);
      // O registro manual criado com o pedido continua pendente; o enviado deve ser o aprovado.
      expect(store.created[0].payment).toMatchObject({ status: 'APPROVED', gatewayTransactionId: `tx-${order.code}` });
      expect(store.created[0].totals).toHaveProperty('shippingService');
    });

    it('validar duas vezes (dois cliques, duas abas) valida e envia uma vez só', async () => {
      const store = new FakeStoreSystem();
      setErpAdapterForTests(store);
      const order = await paidOrder();
      const results = await Promise.allSettled([validateOrder(order.code, ADMIN), validateOrder(order.code, ADMIN)]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect(results.find((r) => r.status === 'rejected')).toMatchObject({ reason: { code: 'ORDER_NOT_VALIDATABLE' } });
      const fresh = (await getAdminOrder(order.code))!;
      expect(fresh.events.filter((e) => e.type === 'ORDER_VALIDATED')).toHaveLength(1);
      expect(store.created).toHaveLength(1);
      await expect(validateOrder(order.code, ADMIN)).rejects.toMatchObject({ code: 'ORDER_NOT_VALIDATABLE' });
    });

    it('pedido cancelado não pode ser validado', async () => {
      const order = await paidOrder();
      await cancelOrderByAdmin(order.code, 'cliente desistiu', ADMIN);
      await expect(validateOrder(order.code, ADMIN)).rejects.toMatchObject({ code: 'ORDER_NOT_VALIDATABLE' });
    });
  });

  describe('novo envio ao sistema da loja', () => {
    it('só para pedido validado com envio pendente; depois de enviado, não há o que reenviar', async () => {
      const order = await paidOrder();
      await expect(resendOrderToErp(order.code)).rejects.toMatchObject({ code: 'ORDER_NOT_RESENDABLE' });
      await validateOrder(order.code, ADMIN); // não conectado: pendente
      const store = new FakeStoreSystem();
      setErpAdapterForTests(store);
      expect((await resendOrderToErp(order.code)).erp.result).toBe('sent');
      expect((await getAdminOrder(order.code))!.erpStatus).toBe('SENT');
      await expect(resendOrderToErp(order.code)).rejects.toMatchObject({ code: 'ORDER_NOT_RESENDABLE' });
      expect(store.created).toHaveLength(1);
    });
  });

  describe('cancelamento pelo painel', () => {
    it('pedido pago: cancela, avisa que o reembolso é manual e registra quem cancelou só internamente', async () => {
      const order = await paidOrder();
      const { refundNeeded } = await cancelOrderByAdmin(order.code, 'produto com defeito', ADMIN);
      expect(refundNeeded).toBe(true);
      const fresh = (await getAdminOrder(order.code))!;
      expect(fresh).toMatchObject({ status: 'CANCELLED', cancelReason: 'produto com defeito' });
      const visible = fresh.events.find((e) => e.type === 'ORDER_CANCELLED')!;
      expect(visible.description).not.toContain('Lojista Teste');
      expect(fresh.events.find((e) => e.type === 'ADMIN_ORDER_CANCELLED')!.description).toContain('Lojista Teste');
      await expect(cancelOrderByAdmin(order.code, 'de novo', ADMIN)).rejects.toMatchObject({ code: 'CANCELLATION_NOT_ALLOWED' });
    });

    it('pedido já enviado ao sistema da loja: o cancelamento também é avisado ao sistema', async () => {
      const store = new FakeStoreSystem();
      setErpAdapterForTests(store);
      const order = await paidOrder();
      await validateOrder(order.code, ADMIN);
      const { outcome } = await cancelOrderByAdmin(order.code, 'cliente desistiu', ADMIN);
      expect(outcome.erp.result).toBe('ok');
      expect(store.cancelled).toEqual([order.code]);
    });

    it('pedido sem pagamento: cancela sem pedir reembolso', async () => {
      const { order } = await placeOrder(userId, addressId);
      expect((await cancelOrderByAdmin(order.code, 'pedido duplicado', ADMIN)).refundNeeded).toBe(false);
    });
  });

  describe('listas, busca e alertas', () => {
    it('separa os pedidos por lista, busca e conta', async () => {
      const awaiting = (await placeOrder(userId, addressId)).order;
      const toValidate = await paidOrder();
      const validated = await paidOrder();
      await validateOrder(validated.code, ADMIN);

      const counts = await countAdminOrderViews();
      expect(counts).toMatchObject({ validar: 1, 'aguardando-pagamento': 1, 'em-preparacao': 1, 'envio-pendente': 1, todos: 3, alertas: 0 });
      expect((await listAdminOrders({ view: 'validar' })).items.map((o) => o.code)).toEqual([toValidate.code]);
      expect((await listAdminOrders({ view: 'envio-pendente' })).items.map((o) => o.code)).toEqual([validated.code]);
      expect((await listAdminOrders({ view: 'todos', search: awaiting.code.toLowerCase() })).items.map((o) => o.code)).toEqual([awaiting.code]);
      expect((await listAdminOrders({ view: 'todos', search: 'cliente teste' })).total).toBe(3);
      expect((await listAdminOrders({ view: 'todos', search: 'ninguém' })).total).toBe(0);
    });

    it('pedido com divergência de pagamento aparece em "Com alerta"', async () => {
      const order = await paidOrder();
      await recordPaymentReview('MERCADO_PAGO', `teste-divergencia-${order.code}`, order.id, 'PAYMENT_DIVERGENCE', 'Valor pago diferente do total.');
      const list = await listAdminOrders({ view: 'alertas' });
      expect(list.items.map((o) => o.code)).toEqual([order.code]);
      expect(list.items[0]._count.events).toBe(1);
    });

    it('paginação: página fora do intervalo cai na última válida', async () => {
      await placeOrder(userId, addressId);
      const page = await listAdminOrders({ view: 'todos', page: 99 });
      expect(page).toMatchObject({ page: 1, pages: 1, total: 1 });
    });
  });
});
