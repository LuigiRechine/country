import './env';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { hasTestDb } from './env';
import { prisma } from '@/lib/db/client';
import type { ErpAdapter } from '@/lib/erp/adapter';
import { NotConnectedErpAdapter } from '@/lib/erp/adapters/not-connected';
import { erpFail, erpOk, erpOrderPayloadSchema, type ErpOrderPayload } from '@/lib/erp/contracts';
import { getErpAdapter, setErpAdapterForTests } from '@/lib/erp';
import {
  applyInboundEvent, buildErpOrderPayload, cancelOrder, getErpStock, getOrderErpState, listErpProducts, submitOrderToErp, updateOrderInErp,
} from '@/lib/services/erp-sync-service';
import { findOrderByRef } from '@/lib/services/order-service';
import { approvePayment, createTestAddress, createTestUser, placeOrder, resetEverythingAndSeed, resetTransactional, variantOf } from './helpers';

/** ERP de mentira, usado SOMENTE nos testes, para validar o contrato com um adaptador "conectado". */
class FakeLiveAdapter implements ErpAdapter {
  readonly info: ErpAdapter['info'] = { name: 'fake-live', mode: 'live' };
  private readonly offline = new NotConnectedErpAdapter();
  created: { payload: ErpOrderPayload; key?: string }[] = [];
  cancelled: string[] = [];
  nextCreate: 'ok' | 'unavailable' | 'rejected' = 'ok';
  delayMs = 0;

  listProducts: ErpAdapter['listProducts'] = (q, ctx) => this.offline.listProducts(q, ctx);
  getStock: ErpAdapter['getStock'] = (q, ctx) => this.offline.getStock(q, ctx);
  parseInbound: ErpAdapter['parseInbound'] = (raw) => this.offline.parseInbound(raw);

  async createOrder(payload: ErpOrderPayload, ctx: { correlationId: string; idempotencyKey?: string }) {
    if (this.delayMs) await new Promise((r) => setTimeout(r, this.delayMs));
    if (this.nextCreate === 'unavailable') return erpFail('UNAVAILABLE', 'timeout', true);
    if (this.nextCreate === 'rejected') return erpFail('REJECTED', 'cliente bloqueado');
    this.created.push({ payload, key: ctx.idempotencyKey });
    return erpOk({ erpOrderId: `ERP-${payload.orderCode}`, erpStatus: 'received' });
  }
  async getOrder(erpOrderId: string) { return erpOk({ erpOrderId, erpStatus: 'separando', mappedStatus: 'PROCESSING' as const }); }
  async updateOrder() { return erpOk({ updated: true }); }
  async cancelOrder(c: { orderCode: string }) { this.cancelled.push(c.orderCode); return erpOk({ cancelled: true }); }
}

describe.skipIf(!hasTestDb)('integração genérica com o ERP', () => {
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

  describe('adaptador provisório (não conectado)', () => {
    it('é o adaptador padrão e se identifica como não conectado', () => {
      expect(getErpAdapter().info).toEqual({ name: 'not-connected', mode: 'not_connected' });
    });

    it('valida os dados e responde NOT_CONNECTED, sem fingir sucesso', async () => {
      const a = new NotConnectedErpAdapter();
      const ctx = { correlationId: 'c1' };
      expect(await a.listProducts({ page: 1, pageSize: 10 }, ctx)).toMatchObject({ ok: false, code: 'NOT_CONNECTED', retryable: false });
      expect(await a.getStock({ items: [{ sku: 'EC000001-3B1F0A-38' }] }, ctx)).toMatchObject({ ok: false, code: 'NOT_CONNECTED' });
      expect(await a.getOrder('X-1', ctx)).toMatchObject({ ok: false, code: 'NOT_CONNECTED' });
      expect(await a.cancelOrder({ orderCode: 'EC-1', erpOrderId: 'X', reason: 'desistência' }, ctx)).toMatchObject({ code: 'NOT_CONNECTED' });
      expect(await a.updateOrder('X-1', { type: 'note', note: 'olá' }, ctx)).toMatchObject({ code: 'NOT_CONNECTED' });
    });

    it('dados inválidos são recusados antes de qualquer envio (INVALID_REQUEST)', async () => {
      const a = new NotConnectedErpAdapter();
      const ctx = { correlationId: 'c1' };
      expect(await a.getStock({ items: [{}] } as never, ctx)).toMatchObject({ ok: false, code: 'INVALID_REQUEST' });
      expect(await a.cancelOrder({ orderCode: '', erpOrderId: '', reason: 'x' } as never, ctx)).toMatchObject({ code: 'INVALID_REQUEST' });
      expect(await a.createOrder({ orderCode: 'EC-1' } as never, ctx)).toMatchObject({ code: 'INVALID_REQUEST' });
      expect(await a.updateOrder('X-1', { type: 'inexistente' } as never, ctx)).toMatchObject({ code: 'INVALID_REQUEST' });
    });

    it('registra cada operação no log, com o resultado NOT_CONNECTED', async () => {
      await listErpProducts({ search: 'bota' });
      await getErpStock({ items: [{ sku: 'EC000001-3B1F0A-38' }] });
      const logs = await prisma.erpOperationLog.findMany({ orderBy: { id: 'asc' } });
      expect(logs.map((l) => [l.operation, l.outcome, l.adapter])).toEqual([
        ['LIST_PRODUCTS', 'NOT_CONNECTED', 'not-connected'],
        ['GET_STOCK', 'NOT_CONNECTED', 'not-connected'],
      ]);
      expect(logs[0].correlationId).toBeTruthy();
      expect(JSON.stringify(logs)).not.toContain('cliente@example.com'); // sem dados pessoais nos logs
    });
  });

  describe('envio de pedido ao ERP', () => {
    it('monta o payload canônico válido a partir do pedido', async () => {
      const order = await paidOrder();
      const payload = buildErpOrderPayload((await findOrderByRef(order.id))!);
      expect(erpOrderPayloadSchema.safeParse(payload).success).toBe(true);
      expect(payload).toMatchObject({
        orderCode: order.code, idempotencyKey: `erp-order-${order.code}`,
        customer: { name: 'Cliente Teste', email: 'cliente@example.com' },
        shippingAddress: { cep: '18200170', city: 'Itapetininga', state: 'SP' },
        totals: { currency: 'BRL', subtotalCents: 109980, discountCents: 5499, shippingCents: 0, shippingStatus: 'FREE', totalCents: 104481 },
        payment: { method: 'PIX', status: 'APPROVED' },
      });
      expect(payload.items[0]).toMatchObject({ quantity: 2, unitPriceCents: 54990, totalCents: 109980 });
    });

    it('rejeita payload com valores inconsistentes', async () => {
      const order = await paidOrder();
      const payload = buildErpOrderPayload((await findOrderByRef(order.id))!);
      expect(erpOrderPayloadSchema.safeParse({ ...payload, totals: { ...payload.totals, totalCents: 1 } }).success).toBe(false);
      expect(erpOrderPayloadSchema.safeParse({ ...payload, items: [] }).success).toBe(false);
    });

    it('não envia pedido sem pagamento aprovado', async () => {
      const { order } = await placeOrder(userId, addressId);
      await expect(submitOrderToErp(order.code)).rejects.toMatchObject({ code: 'PAYMENT_NOT_APPROVED', status: 409 });
      expect(await prisma.erpOperationLog.count({ where: { operation: 'CREATE_ORDER' } })).toBe(0);
    });

    it('com o ERP não conectado: nada é enviado e o pedido NÃO é marcado como enviado', async () => {
      const order = await paidOrder();
      const result = await submitOrderToErp(order.code);
      expect(result).toMatchObject({ ok: false, erp: { adapter: 'not-connected', mode: 'not_connected', result: 'not_connected', code: 'NOT_CONNECTED' } });
      const after = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
      expect(after).toMatchObject({ erpStatus: 'NOT_SENT', erpOrderId: null, erpSyncedAt: null, erpAttempts: 0, status: 'CONFIRMED', paymentStatus: 'APPROVED' });
      expect(after.erpLastError).toContain('Nenhum ERP está conectado');
      const log = await prisma.erpOperationLog.findFirstOrThrow({ where: { operation: 'CREATE_ORDER' } });
      expect(log).toMatchObject({ outcome: 'NOT_CONNECTED', orderId: order.id });
      // Pode repetir à vontade, sem efeito colateral.
      await submitOrderToErp(order.code);
      expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).erpAttempts).toBe(0);
    });

    it('troca de adaptador sem mudar o serviço: envia uma única vez e guarda o id externo', async () => {
      const adapter = new FakeLiveAdapter();
      setErpAdapterForTests(adapter);
      const order = await paidOrder();

      const first = await submitOrderToErp(order.code);
      expect(first).toMatchObject({ ok: true, erp: { result: 'sent', adapter: 'fake-live' }, order: { erpStatus: 'SENT', erpOrderId: `ERP-${order.code}` } });
      const second = await submitOrderToErp(order.id);
      expect(second.erp.result).toBe('already_sent');

      expect(adapter.created).toHaveLength(1);
      expect(adapter.created[0].key).toBe(`erp-order-${order.code}`);
      const saved = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
      expect(saved).toMatchObject({ erpStatus: 'SENT', erpOrderId: `ERP-${order.code}`, erpAttempts: 1, erpLastError: null });
      expect(saved.erpSyncedAt).toBeInstanceOf(Date);
      expect(await prisma.erpOperationLog.count({ where: { operation: 'CREATE_ORDER', outcome: 'SUCCESS' } })).toBe(1);
    });

    it('chamadas simultâneas não enviam o pedido em duplicidade', async () => {
      const adapter = new FakeLiveAdapter();
      adapter.delayMs = 150;
      setErpAdapterForTests(adapter);
      const order = await paidOrder();

      const results = await Promise.allSettled(Array.from({ length: 5 }, () => submitOrderToErp(order.code)));
      expect(adapter.created).toHaveLength(1);
      const okCount = results.filter((r) => r.status === 'fulfilled' && r.value.ok).length;
      const inProgress = results.filter((r) => r.status === 'rejected' && (r.reason as { code: string }).code === 'ERP_SYNC_IN_PROGRESS').length;
      expect(okCount + inProgress).toBe(5);
      expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).erpStatus).toBe('SENT');
    });

    it('falha temporária marca FAILED e permite reenvio; recusa também fica registrada', async () => {
      const adapter = new FakeLiveAdapter();
      setErpAdapterForTests(adapter);
      const order = await paidOrder();

      adapter.nextCreate = 'unavailable';
      expect(await submitOrderToErp(order.code)).toMatchObject({ ok: false, erp: { result: 'failed', code: 'UNAVAILABLE' }, order: { erpStatus: 'FAILED' } });
      expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).erpAttempts).toBe(1);

      adapter.nextCreate = 'rejected';
      expect(await submitOrderToErp(order.code)).toMatchObject({ erp: { code: 'REJECTED' }, order: { erpStatus: 'FAILED' } });

      adapter.nextCreate = 'ok';
      expect(await submitOrderToErp(order.code)).toMatchObject({ ok: true, order: { erpStatus: 'SENT' } });
      expect(adapter.created).toHaveLength(1);
      expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).erpAttempts).toBe(3);
    });

    it('um envio travado em QUEUED há muito tempo pode ser retomado', async () => {
      const adapter = new FakeLiveAdapter();
      setErpAdapterForTests(adapter);
      const order = await paidOrder();
      await prisma.order.update({ where: { id: order.id }, data: { erpStatus: 'QUEUED' } });
      await expect(submitOrderToErp(order.code)).rejects.toMatchObject({ code: 'ERP_SYNC_IN_PROGRESS' });
      await prisma.$executeRaw`UPDATE "Order" SET "updatedAt" = now() - interval '10 minutes' WHERE id = ${order.id}`;
      expect(await submitOrderToErp(order.code)).toMatchObject({ ok: true });
    });

    it('não envia pedido cancelado', async () => {
      const order = await paidOrder();
      await cancelOrder(order.code, 'desistência do cliente');
      await expect(submitOrderToErp(order.code)).rejects.toMatchObject({ code: 'ORDER_CANCELLED' });
    });
  });

  describe('consulta, atualização e cancelamento', () => {
    it('consulta a situação: local sempre; remota só se o pedido existe no ERP', async () => {
      const order = await paidOrder();
      const before = await getOrderErpState(order.code);
      expect(before.remote).toMatchObject({ available: false });
      expect(before.local).toMatchObject({ status: 'CONFIRMED', paymentStatus: 'APPROVED', erpStatus: 'NOT_SENT' });

      setErpAdapterForTests(new FakeLiveAdapter());
      await submitOrderToErp(order.code);
      expect((await getOrderErpState(order.code)).remote).toMatchObject({ available: true, erpStatus: 'separando', mappedStatus: 'PROCESSING' });
    });

    it('atualização exige o pedido já estar no ERP', async () => {
      const order = await paidOrder();
      await expect(updateOrderInErp(order.code, { type: 'note', note: 'Entregar à tarde' })).rejects.toMatchObject({ code: 'ORDER_NOT_IN_ERP', status: 409 });
      setErpAdapterForTests(new FakeLiveAdapter());
      await submitOrderToErp(order.code);
      expect(await updateOrderInErp(order.code, { type: 'note', note: 'Entregar à tarde' })).toMatchObject({ ok: true, erp: { result: 'ok' } });
    });

    it('cancela no site e avisa o ERP quando o pedido já está lá', async () => {
      const adapter = new FakeLiveAdapter();
      setErpAdapterForTests(adapter);
      const order = await paidOrder();
      await submitOrderToErp(order.code);
      const result = await cancelOrder(order.code, 'cliente desistiu');
      expect(result).toMatchObject({ ok: true, order: { status: 'CANCELLED' }, erp: { result: 'ok' } });
      expect(adapter.cancelled).toEqual([order.code]);
      const saved = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
      expect(saved).toMatchObject({ status: 'CANCELLED', cancelReason: 'cliente desistiu' });
      expect(saved.cancelledAt).toBeInstanceOf(Date);
      expect(await prisma.stockMovement.count({ where: { orderId: order.id, kind: 'SITE_ORDER_CANCELLED' } })).toBe(1);
    });

    it('cancela só no site quando o pedido nunca foi ao ERP, e sem ERP conectado mantém o aviso pendente', async () => {
      const { order } = await placeOrder(userId, addressId);
      expect(await cancelOrder(order.code, 'não quero mais')).toMatchObject({ ok: true, order: { status: 'CANCELLED' }, erp: { result: 'skipped' } });
      expect(await prisma.erpOperationLog.count({ where: { operation: 'CANCEL_ORDER' } })).toBe(0);

      const sent = await paidOrder();
      await prisma.order.update({ where: { id: sent.id }, data: { erpOrderId: 'ERP-EXISTENTE', erpStatus: 'SENT' } });
      const result = await cancelOrder(sent.code, 'cliente desistiu');
      expect(result).toMatchObject({ ok: false, order: { status: 'CANCELLED' }, erp: { result: 'not_connected' } }); // local cancelado, ERP ainda não avisado
      expect(await prisma.erpOperationLog.findFirstOrThrow({ where: { operation: 'CANCEL_ORDER' } })).toMatchObject({ outcome: 'NOT_CONNECTED' });
    });

    it('não cancela pedido já enviado ao cliente', async () => {
      const order = await paidOrder();
      await prisma.order.update({ where: { id: order.id }, data: { status: 'SHIPPED' } });
      await expect(cancelOrder(order.code, 'tarde demais')).rejects.toMatchObject({ code: 'CANCELLATION_NOT_ALLOWED' });
    });
  });

  describe('atualizações recebidas do ERP', () => {
    it('aceite do pedido grava o id externo e marca como enviado', async () => {
      const order = await paidOrder();
      expect(await applyInboundEvent({ eventId: 'evt-aceite-0001', type: 'order.accepted', orderCode: order.code, erpOrderId: 'ERP-777' })).toMatchObject({ status: 'applied' });
      expect(await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).toMatchObject({ erpStatus: 'SENT', erpOrderId: 'ERP-777' });
    });

    it('mudanças de status seguem o fluxo e transições inválidas são recusadas e registradas', async () => {
      const order = await paidOrder();
      expect(await applyInboundEvent({ eventId: 'evt-status-0001', type: 'order.status_changed', orderCode: order.code, status: 'PROCESSING' })).toMatchObject({ status: 'applied' });
      expect(await applyInboundEvent({ eventId: 'evt-status-0002', type: 'order.status_changed', orderCode: order.code, status: 'SHIPPED' })).toMatchObject({ status: 'applied' });
      expect(await applyInboundEvent({ eventId: 'evt-status-0003', type: 'order.status_changed', orderCode: order.code, status: 'PROCESSING' }))
        .toMatchObject({ status: 'rejected', reason: 'INVALID_TRANSITION:SHIPPED->PROCESSING' });
      expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe('SHIPPED');
      expect(await prisma.erpInboundEvent.findUniqueOrThrow({ where: { eventId: 'evt-status-0003' } })).toMatchObject({ processingError: 'INVALID_TRANSITION:SHIPPED->PROCESSING' });
    });

    it('cancelamento vindo do ERP cancela o pedido', async () => {
      const order = await paidOrder();
      await applyInboundEvent({ eventId: 'evt-cancel-0001', type: 'order.cancelled', orderCode: order.code, reason: 'sem estoque na loja física' });
      expect(await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).toMatchObject({ status: 'CANCELLED', cancelReason: 'sem estoque na loja física' });
    });

    it('o mesmo evento (eventId) é processado uma única vez', async () => {
      const order = await paidOrder();
      const event = { eventId: 'evt-duplicado-01', type: 'order.status_changed' as const, orderCode: order.code, status: 'PROCESSING' as const };
      expect(await applyInboundEvent(event)).toMatchObject({ status: 'applied' });
      expect(await applyInboundEvent(event)).toMatchObject({ status: 'duplicate' });
      expect(await prisma.orderEvent.count({ where: { orderId: order.id, type: 'ERP_STATUS' } })).toBe(1);
    });

    it('evento de pedido desconhecido é rejeitado, sem erro', async () => {
      expect(await applyInboundEvent({ eventId: 'evt-orfao-0001', type: 'order.accepted', orderCode: 'EC-NAOEXISTE', erpOrderId: 'X' })).toMatchObject({ status: 'rejected', reason: 'ORDER_NOT_FOUND' });
    });

    it('atualização de estoque grava o retrato do ERP e registra a movimentação', async () => {
      const variant = await prisma.productVariant.findFirstOrThrow({ where: { productId: 1 }, orderBy: { id: 'asc' } });
      expect(variant).toMatchObject({ availability: 'UNKNOWN', erpQuantity: null });
      const result = await applyInboundEvent({
        eventId: 'evt-estoque-0001', type: 'stock.updated',
        items: [{ sku: variant.sku, quantity: 4, erpVariantId: 'ERP-V-9' }, { sku: 'SKU-INEXISTENTE', quantity: 1 }, { erpVariantId: 'ERP-V-9', quantity: 0 }],
      });
      expect(result).toMatchObject({ status: 'rejected', reason: '1 item(ns) não reconhecido(s)' });
      const after = await prisma.productVariant.findUniqueOrThrow({ where: { id: variant.id } });
      expect(after).toMatchObject({ erpQuantity: 0, availability: 'OUT_OF_STOCK', erpVariantId: 'ERP-V-9' }); // último valor informado
      const movements = await prisma.stockMovement.findMany({ where: { variantId: variant.id } });
      expect(movements).toHaveLength(2);
      expect(movements.every((m) => m.kind === 'ERP_SNAPSHOT' && m.source === 'ERP' && m.appliedToSnapshot && m.erpReference === 'evt-estoque-0001')).toBe(true);
    });

    it('item esgotado pelo ERP deixa de poder ser comprado', async () => {
      const v = variantOf(1);
      const variant = await prisma.productVariant.findFirstOrThrow({ where: { productId: 1, color: v.color, size: v.size } });
      await applyInboundEvent({ eventId: 'evt-estoque-0002', type: 'stock.updated', items: [{ sku: variant.sku, quantity: 0 }] });
      await expect(placeOrder(userId, addressId)).rejects.toMatchObject({ code: 'ITEM_UNAVAILABLE' });
    });
  });

  it('as consultas de produtos e estoque passam pelo adaptador e pelo log', async () => {
    const result = await listErpProducts({ search: 'bota', page: '2' });
    expect(result.result).toMatchObject({ ok: false, code: 'NOT_CONNECTED' });
    expect(await prisma.erpOperationLog.findFirstOrThrow()).toMatchObject({ operation: 'LIST_PRODUCTS', requestSummary: { page: 2, pageSize: 50, hasSearch: true } });
    await expect(getErpStock({ items: [] })).rejects.toBeTruthy(); // validação Zod
  });
});
