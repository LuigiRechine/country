import type {
  ErpCallContext, ErpCancellation, ErpInboundEvent, ErpOrderInfo, ErpOrderPayload, ErpOrderUpdate,
  ErpProductPage, ErpProductQuery, ErpResult, ErpStockItem, ErpStockQuery,
} from '@/lib/erp/contracts';

export interface ErpAdapterInfo {
  name: string;
  /** `not_connected`: nada sai do site. `live`: conectado a um ERP real. */
  mode: 'not_connected' | 'live';
}

/**
 * Contrato que todo adaptador do ERP deve cumprir. Páginas, componentes e rotas internas
 * dependem SOMENTE desta interface: trocar o adaptador não exige alterar mais nada.
 */
export interface ErpAdapter {
  readonly info: ErpAdapterInfo;

  listProducts(query: ErpProductQuery, ctx: ErpCallContext): Promise<ErpResult<ErpProductPage>>;
  getStock(query: ErpStockQuery, ctx: ErpCallContext): Promise<ErpResult<ErpStockItem[]>>;

  /** Deve ser idempotente para a mesma `ctx.idempotencyKey`. */
  createOrder(order: ErpOrderPayload, ctx: ErpCallContext): Promise<ErpResult<{ erpOrderId: string; erpStatus?: string }>>;
  getOrder(erpOrderId: string, ctx: ErpCallContext): Promise<ErpResult<ErpOrderInfo>>;
  updateOrder(erpOrderId: string, update: ErpOrderUpdate, ctx: ErpCallContext): Promise<ErpResult<{ updated: boolean }>>;
  cancelOrder(cancellation: ErpCancellation, ctx: ErpCallContext): Promise<ErpResult<{ cancelled: boolean }>>;

  /** Traduz o corpo recebido do ERP em eventos canônicos. O adaptador real faz a tradução; o provisório só aceita o formato canônico. */
  parseInbound(raw: unknown): ErpResult<ErpInboundEvent[]>;
}
