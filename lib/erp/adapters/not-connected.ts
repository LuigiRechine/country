import type { ErpAdapter } from '@/lib/erp/adapter';
import {
  erpCancellationSchema, erpFail, erpInboundBodySchema, erpInboundEventSchema, erpOrderPayloadSchema,
  erpOrderUpdateSchema, erpProductQuerySchema, erpStockQuerySchema,
  type ErpCallContext, type ErpCancellation, type ErpInboundEvent, type ErpOrderInfo, type ErpOrderPayload,
  type ErpOrderUpdate, type ErpProductPage, type ErpProductQuery, type ErpResult, type ErpStockItem, type ErpStockQuery,
} from '@/lib/erp/contracts';

const NOT_CONNECTED_MESSAGE =
  'Nenhum ERP está conectado. A operação foi validada, mas nada foi enviado nem consultado.';

/**
 * ADAPTADOR PROVISÓRIO — NÃO CONECTADO.
 * Valida os dados e responde de forma padronizada, mas jamais finge que algo foi enviado:
 * toda operação termina em `NOT_CONNECTED`. Não altera estoque nem confirma nada externo.
 */
export class NotConnectedErpAdapter implements ErpAdapter {
  readonly info: ErpAdapter['info'] = { name: 'not-connected', mode: 'not_connected' };

  private reject(schema: { safeParse: (v: unknown) => { success: boolean; error?: { issues: unknown[] } } }, value: unknown) {
    const parsed = schema.safeParse(value);
    return parsed.success ? null : erpFail('INVALID_REQUEST', 'Dados inválidos para o ERP.', false, parsed.error?.issues);
  }

  private notConnected(): ErpResult<never> {
    return erpFail('NOT_CONNECTED', NOT_CONNECTED_MESSAGE, false);
  }

  async listProducts(query: ErpProductQuery, _ctx: ErpCallContext): Promise<ErpResult<ErpProductPage>> {
    return this.reject(erpProductQuerySchema, query) ?? this.notConnected();
  }
  async getStock(query: ErpStockQuery, _ctx: ErpCallContext): Promise<ErpResult<ErpStockItem[]>> {
    return this.reject(erpStockQuerySchema, query) ?? this.notConnected();
  }
  async createOrder(order: ErpOrderPayload, _ctx: ErpCallContext): Promise<ErpResult<{ erpOrderId: string; erpStatus?: string }>> {
    return this.reject(erpOrderPayloadSchema, order) ?? this.notConnected();
  }
  async getOrder(erpOrderId: string, _ctx: ErpCallContext): Promise<ErpResult<ErpOrderInfo>> {
    return erpOrderId ? this.notConnected() : erpFail('INVALID_REQUEST', 'erpOrderId obrigatório.');
  }
  async updateOrder(erpOrderId: string, update: ErpOrderUpdate, _ctx: ErpCallContext): Promise<ErpResult<{ updated: boolean }>> {
    return (erpOrderId ? null : erpFail('INVALID_REQUEST', 'erpOrderId obrigatório.')) ?? this.reject(erpOrderUpdateSchema, update) ?? this.notConnected();
  }
  async cancelOrder(cancellation: ErpCancellation, _ctx: ErpCallContext): Promise<ErpResult<{ cancelled: boolean }>> {
    return this.reject(erpCancellationSchema, cancellation) ?? this.notConnected();
  }

  parseInbound(raw: unknown): ErpResult<ErpInboundEvent[]> {
    const body = erpInboundBodySchema.safeParse(raw);
    if (!body.success) return erpFail('INVALID_REQUEST', 'Corpo inválido: esperado { events: [...] }.', false, body.error.issues);
    const events: ErpInboundEvent[] = [];
    for (const [index, item] of body.data.events.entries()) {
      const parsed = erpInboundEventSchema.safeParse(item);
      if (!parsed.success) return erpFail('INVALID_REQUEST', `Evento ${index} inválido.`, false, parsed.error.issues);
      events.push(parsed.data);
    }
    return { ok: true, data: events };
  }
}
