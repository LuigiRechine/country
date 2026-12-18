// Contrato do gateway de pagamentos (ADR-006 e ADR-008). O serviço de pagamentos depende só
// desta interface; o adaptador do Mercado Pago (API de Orders) fica em ./mercadopago/.
// Valores SEMPRE em centavos aqui dentro; a conversão para o formato do gateway é do adaptador.

export type GatewayMethod = 'PIX' | 'CREDIT_CARD';

export interface GatewayPayer {
  email: string;
  firstName?: string;
  lastName?: string;
  /** Repassado ao gateway e NUNCA gravado (ADR-003). */
  identification?: { type: string; number: string };
}

export interface GatewayShipmentAddress {
  zipCode: string;
  streetName: string;
  streetNumber: string;
  neighborhood: string;
  city: string;
  state: string;
  complement?: string | null;
}

export interface GatewayItem {
  title: string;
  unitPriceCents: number;
  quantity: number;
  externalCode?: string;
}

/** Dados do cartão já TOKENIZADOS pelo formulário seguro do gateway (nunca o número). */
export interface GatewayCardData {
  token: string;
  /** Bandeira, ex.: "visa", "master". */
  paymentMethodId: string;
  installments: number;
}

export interface CreateGatewayOrderInput {
  /** Repetir a mesma chave nunca cria uma segunda cobrança. */
  idempotencyKey: string;
  /** Código público do pedido (EC-XXXXXXXX). */
  externalReference: string;
  amountCents: number;
  method: GatewayMethod;
  card?: GatewayCardData;
  payer: GatewayPayer;
  shipment?: GatewayShipmentAddress;
  items?: GatewayItem[];
  description?: string;
  statementDescriptor?: string;
}

/** Estado de um pedido no gateway, já normalizado e validado. */
export interface GatewayOrder {
  id: string;
  externalReference: string | null;
  status: string;
  statusDetail: string | null;
  totalAmountCents: number;
  totalPaidAmountCents: number | null;
  payment: GatewayPayment | null;
}

export interface GatewayPayment {
  id: string;
  status: string;
  statusDetail: string | null;
  amountCents: number;
  methodId: string | null;
  /** `bank_transfer` (Pix), `credit_card`, `debit_card`, `ticket`... */
  methodType: string | null;
  installments: number | null;
  pix: { qrCode: string | null; qrCodeBase64: string | null; ticketUrl: string | null } | null;
  expiresAt: string | null;
}

export type GatewayErrorCode =
  | 'NOT_CONFIGURED'   // sem credencial
  | 'INVALID_REQUEST'  // o gateway recusou os dados (4xx)
  | 'NOT_FOUND'
  | 'CONFLICT'         // ex.: pedido não pode mais ser cancelado
  | 'UNAVAILABLE'      // rede, tempo esgotado, 5xx: pode tentar de novo
  | 'INVALID_RESPONSE';

export type GatewayResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: GatewayErrorCode; message: string; httpStatus?: number; retryable: boolean };

export interface GatewayInfo {
  name: string;
  mode: 'not_configured' | 'sandbox' | 'production';
}

export interface PaymentGateway {
  readonly info: GatewayInfo;
  createOrder(input: CreateGatewayOrderInput): Promise<GatewayResult<GatewayOrder>>;
  getOrder(id: string): Promise<GatewayResult<GatewayOrder>>;
  cancelOrder(id: string, idempotencyKey: string): Promise<GatewayResult<GatewayOrder>>;
}
