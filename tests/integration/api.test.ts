import './env';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { hasTestDb, INBOUND_TOKEN, INTERNAL_TOKEN } from './env';
import { prisma } from '@/lib/db/client';
import { proxy } from '@/proxy';
import { GET as statusGET } from '@/app/api/integrations/erp/status/route';
import { GET as productsGET } from '@/app/api/integrations/erp/products/route';
import { GET as stockGET, POST as stockPOST } from '@/app/api/integrations/erp/stock/route';
import { GET as ordersGET, POST as ordersPOST } from '@/app/api/integrations/erp/orders/route';
import { GET as orderGET, PATCH as orderPATCH } from '@/app/api/integrations/erp/orders/[id]/route';
import { POST as cancelPOST } from '@/app/api/integrations/erp/cancellations/route';
import { POST as updatesPOST } from '@/app/api/integrations/erp/updates/route';
import { approvePayment, createTestAddress, createTestUser, placeOrder, resetEverythingAndSeed, resetTransactional } from './helpers';

const BASE = 'http://localhost/api/integrations/erp';
const auth = (token = INTERNAL_TOKEN) => ({ authorization: `Bearer ${token}` });
const req = (path: string, init: RequestInit & { token?: string | null; json?: unknown } = {}) => {
  const { token = INTERNAL_TOKEN, json, ...rest } = init;
  return new Request(`${BASE}${path}`, {
    ...rest,
    headers: { ...(token ? auth(token) : {}), ...(json !== undefined ? { 'content-type': 'application/json' } : {}), ...(rest.headers as Record<string, string>) },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
};
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
interface ApiBody {
  ok: boolean;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data?: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  error?: { code: string; message: string; details?: any };
  meta: { requestId: string; adapter?: { name: string; mode: string } };
}
const body = async (res: Response) => (await res.json()) as ApiBody;

describe.skipIf(!hasTestDb)('rotas internas do ERP (/api/integrations/erp)', () => {
  let userId: string;
  let addressId: string;

  beforeAll(resetEverythingAndSeed);
  beforeEach(async () => {
    await resetTransactional();
    userId = (await createTestUser()).id;
    addressId = (await createTestAddress(userId, { isDefault: true })).id;
  });
  afterAll(() => prisma.$disconnect());

  describe('autenticação e formato padrão', () => {
    it('exige token: sem token ou com token errado responde 401', async () => {
      for (const token of [null, 'token-errado-token-errado-token-errado']) {
        const res = await statusGET(req('/status', { token }));
        expect(res.status).toBe(401);
        expect(await body(res)).toMatchObject({ ok: false, error: { code: 'UNAUTHORIZED' } });
      }
      expect((await productsGET(req('/products', { token: null }))).status).toBe(401);
      expect((await ordersPOST(req('/orders', { method: 'POST', token: null, json: {} }))).status).toBe(401);
    });

    it('o token do ERP (inbound) não vale nas rotas internas, e vice-versa', async () => {
      expect((await statusGET(req('/status', { token: INBOUND_TOKEN }))).status).toBe(401);
      const res = await updatesPOST(req('/updates', { method: 'POST', token: INTERNAL_TOKEN, json: { events: [] } }));
      expect(res.status).toBe(401);
    });

    it('não aceita token na URL', async () => {
      expect((await statusGET(new Request(`${BASE}/status?token=${INTERNAL_TOKEN}`))).status).toBe(401);
    });

    it('toda resposta traz o mesmo envelope, requestId e o adaptador ativo', async () => {
      const ok = await body(await statusGET(req('/status')));
      expect(ok).toMatchObject({ ok: true, data: { adapter: { name: 'not-connected', mode: 'not_connected' }, realIntegration: 'pending', configured: { internalApiToken: true, erpInboundToken: true } } });
      expect(ok.meta.requestId).toMatch(/^[0-9a-f-]{36}$/);
      expect(ok.meta.adapter).toEqual({ name: 'not-connected', mode: 'not_connected' });
      const fail = await body(await productsGET(req('/products', { token: null })));
      expect(fail).toMatchObject({ ok: false, error: { code: expect.any(String), message: expect.any(String) }, meta: { requestId: expect.any(String) } });
      expect(JSON.stringify(ok)).not.toContain(INTERNAL_TOKEN);
    });
  });

  describe('produtos e estoque', () => {
    it('produtos: valida a consulta e responde 503 ERP_NOT_CONNECTED', async () => {
      const res = await productsGET(req('/products?search=bota&page=1&pageSize=20'));
      expect(res.status).toBe(503);
      expect(await body(res)).toMatchObject({ ok: false, error: { code: 'ERP_NOT_CONNECTED' } });

      const invalid = await productsGET(req('/products?pageSize=5000'));
      expect(invalid.status).toBe(400);
      expect((await body(invalid)).error?.code).toBe('INVALID_REQUEST');
    });

    it('estoque: aceita GET com sku e POST com corpo; recusa consulta vazia ou mal formada', async () => {
      expect((await stockGET(req('/stock?sku=EC000001-3B1F0A-38&sku=EC000001-3B1F0A-39'))).status).toBe(503);
      expect((await stockPOST(req('/stock', { method: 'POST', json: { items: [{ erpVariantId: 'V1' }] } }))).status).toBe(503);
      expect((await stockGET(req('/stock'))).status).toBe(400);
      expect((await stockPOST(req('/stock', { method: 'POST', json: { items: [{}] } }))).status).toBe(400);
      expect((await stockPOST(req('/stock', { method: 'POST', body: '{não é json', headers: { 'content-type': 'application/json' } }))).status).toBe(400);
    });

    it('registra as consultas no log', async () => {
      await productsGET(req('/products?search=bota'));
      await stockGET(req('/stock?sku=ABC'));
      expect(await prisma.erpOperationLog.count({ where: { outcome: 'NOT_CONNECTED' } })).toBe(2);
    });
  });

  describe('pedidos', () => {
    it('GET /orders lista os pedidos com os três status e filtra', async () => {
      const a = await placeOrder(userId, addressId);
      const b = await placeOrder(userId, addressId);
      await approvePayment(b.order.code);
      const all = await body(await ordersGET(req('/orders')));
      expect(all.data.total).toBe(2);
      expect(all.data.items[0]).toEqual(expect.objectContaining({ code: expect.any(String), status: expect.any(String), paymentStatus: expect.any(String), erpStatus: 'NOT_SENT' }));
      const paid = await body(await ordersGET(req('/orders?paymentStatus=APPROVED')));
      expect(paid.data.items.map((o: { code: string }) => o.code)).toEqual([b.order.code]);
      expect(a.order.code).toBeTruthy();
      expect((await ordersGET(req('/orders?erpStatus=QUALQUER'))).status).toBe(400);
    });

    it('POST /orders: pedido sem pagamento aprovado → 409 e nada é enviado', async () => {
      const { order } = await placeOrder(userId, addressId);
      const res = await ordersPOST(req('/orders', { method: 'POST', json: { orderCode: order.code } }));
      expect(res.status).toBe(409);
      expect(await body(res)).toMatchObject({ error: { code: 'PAYMENT_NOT_APPROVED', details: { status: 'AWAITING_PAYMENT', erpStatus: 'NOT_SENT' } } });
    });

    it('POST /orders: com pagamento aprovado e ERP não conectado → 503 e o pedido segue NOT_SENT', async () => {
      const { order } = await placeOrder(userId, addressId);
      await approvePayment(order.code);
      const res = await ordersPOST(req('/orders', { method: 'POST', json: { orderId: order.id } }));
      expect(res.status).toBe(503);
      const json = await body(res);
      expect(json).toMatchObject({ ok: false, error: { code: 'ERP_NOT_CONNECTED', details: { order: { erpStatus: 'NOT_SENT', erpOrderId: null }, erp: { result: 'not_connected' } } } });
      expect(JSON.stringify(json)).not.toMatch(/enviado ao ERP com sucesso/i);
      expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).erpStatus).toBe('NOT_SENT');
    });

    it('POST /orders: corpo inválido, pedido inexistente', async () => {
      expect((await ordersPOST(req('/orders', { method: 'POST', json: {} }))).status).toBe(400);
      const missing = await ordersPOST(req('/orders', { method: 'POST', json: { orderCode: 'EC-NAOEXISTE' } }));
      expect(missing.status).toBe(404);
      expect((await body(missing)).error?.code).toBe('ORDER_NOT_FOUND');
    });

    it('GET /orders/[id] aceita id ou código e mostra o estado local', async () => {
      const { order } = await placeOrder(userId, addressId);
      for (const ref of [order.id, order.code]) {
        const json = await body(await orderGET(req(`/orders/${ref}`), ctx(ref)));
        expect(json).toMatchObject({ ok: true, data: { local: { code: order.code, status: 'AWAITING_PAYMENT', paymentStatus: 'PENDING', erpStatus: 'NOT_SENT' }, remote: { available: false } } });
      }
      expect((await orderGET(req('/orders/inexistente'), ctx('inexistente'))).status).toBe(404);
    });

    it('PATCH /orders/[id] valida o corpo e exige o pedido no ERP', async () => {
      const { order } = await placeOrder(userId, addressId);
      expect((await orderPATCH(req(`/orders/${order.code}`, { method: 'PATCH', json: { type: 'qualquer' } }), ctx(order.code))).status).toBe(400);
      const res = await orderPATCH(req(`/orders/${order.code}`, { method: 'PATCH', json: { type: 'note', note: 'Entregar à tarde' } }), ctx(order.code));
      expect(res.status).toBe(409);
      expect((await body(res)).error?.code).toBe('ORDER_NOT_IN_ERP');
    });
  });

  describe('cancelamentos', () => {
    it('cancela no site e informa que o ERP não foi avisado (porque o pedido não estava lá)', async () => {
      const { order } = await placeOrder(userId, addressId);
      const res = await cancelPOST(req('/cancellations', { method: 'POST', json: { orderCode: order.code, reason: 'Cliente desistiu' } }));
      expect(res.status).toBe(200);
      expect(await body(res)).toMatchObject({ ok: true, data: { order: { status: 'CANCELLED' }, erp: { result: 'skipped' } } });
    });

    it('com o pedido já no ERP e adaptador desconectado: cancela localmente e responde 503', async () => {
      const { order } = await placeOrder(userId, addressId);
      await approvePayment(order.code);
      await prisma.order.update({ where: { id: order.id }, data: { erpOrderId: 'ERP-1', erpStatus: 'SENT' } });
      const res = await cancelPOST(req('/cancellations', { method: 'POST', json: { orderCode: order.code, reason: 'Cliente desistiu' } }));
      expect(res.status).toBe(503);
      expect(await body(res)).toMatchObject({ error: { code: 'ERP_NOT_CONNECTED', details: { order: { status: 'CANCELLED' } } } });
    });

    it('valida o motivo e o pedido', async () => {
      expect((await cancelPOST(req('/cancellations', { method: 'POST', json: { orderCode: 'EC-1', reason: 'x' } }))).status).toBe(400);
      expect((await cancelPOST(req('/cancellations', { method: 'POST', json: { reason: 'Motivo válido' } }))).status).toBe(400);
    });
  });

  describe('recebimento de atualizações do ERP', () => {
    const inbound = (json: unknown, token: string | null = INBOUND_TOKEN) => req('/updates', { method: 'POST', token, json });

    it('exige o token do ERP', async () => {
      expect((await updatesPOST(inbound({ events: [] }, null))).status).toBe(401);
      expect((await updatesPOST(inbound({ events: [] }, 'x'.repeat(40)))).status).toBe(401);
    });

    it('aplica eventos válidos e é idempotente', async () => {
      const { order } = await placeOrder(userId, addressId);
      await approvePayment(order.code);
      const events = { events: [
        { eventId: 'evt-api-aceite-1', type: 'order.accepted', orderCode: order.code, erpOrderId: 'ERP-55' },
        { eventId: 'evt-api-status-1', type: 'order.status_changed', orderCode: order.code, status: 'PROCESSING' },
      ] };
      const first = await body(await updatesPOST(inbound(events)));
      expect(first.data.results.map((r: { status: string }) => r.status)).toEqual(['applied', 'applied']);
      const again = await body(await updatesPOST(inbound(events)));
      expect(again.data.results.map((r: { status: string }) => r.status)).toEqual(['duplicate', 'duplicate']);
      expect(await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).toMatchObject({ status: 'PROCESSING', erpStatus: 'SENT', erpOrderId: 'ERP-55' });
    });

    it('recusa corpo ou evento inválido sem aplicar nada', async () => {
      expect((await updatesPOST(inbound({}))).status).toBe(400);
      expect((await updatesPOST(inbound({ events: [{ eventId: 'curto', type: 'x' }] }))).status).toBe(400);
      expect(await prisma.erpInboundEvent.count()).toBe(0);
    });
  });

  describe('proteção de páginas privadas (proxy)', () => {
    const call = (path: string, cookie?: string) =>
      proxy(new NextRequest(`http://localhost${path}`, { headers: cookie ? { cookie } : {} }));

    it('sem cookie de sessão, redireciona páginas privadas para o login com retorno', () => {
      for (const path of ['/minha-conta', '/minha-conta/qualquer', '/pedidos/EC-ABC', '/checkout']) {
        const res = call(path);
        expect(res.status).toBe(307);
        expect(new URL(res.headers.get('location')!).pathname).toBe('/login');
        expect(new URL(res.headers.get('location')!).searchParams.get('next')).toBe(path);
      }
    });

    it('com cookie deixa passar (a validação real fica na camada de dados)', () => {
      expect(call('/minha-conta', 'session=abc').headers.get('location')).toBeNull();
    });
  });
});
