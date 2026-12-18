import { env } from '@/lib/env';
import type { PaymentGateway } from '@/lib/payments/gateway';
import { MercadoPagoOrdersGateway } from '@/lib/payments/mercadopago/orders-gateway';
import { NotConfiguredPaymentGateway } from '@/lib/payments/not-configured';

let override: PaymentGateway | null = null;
let cached: PaymentGateway | null = null;

/**
 * Gateway ativo (somente no servidor). Sem MERCADOPAGO_ACCESS_TOKEN o pagamento online fica
 * desligado e o pedido segue pelo WhatsApp (RN-013).
 */
export function getPaymentGateway(): PaymentGateway {
  if (override) return override;
  cached ??= (() => {
    const e = env();
    if (!e.MERCADOPAGO_ACCESS_TOKEN) return new NotConfiguredPaymentGateway();
    return new MercadoPagoOrdersGateway({
      accessToken: e.MERCADOPAGO_ACCESS_TOKEN,
      mode: e.MERCADOPAGO_MODE,
      baseUrl: e.MERCADOPAGO_API_BASE_URL,
      timeoutMs: e.MERCADOPAGO_TIMEOUT_MS,
    });
  })();
  return cached;
}

/** O pagamento online está ligado neste servidor (há credencial). */
export const onlinePaymentEnabled = () => getPaymentGateway().info.mode !== 'not_configured';

/** Chave pública para o formulário de cartão (pode ir ao navegador). */
export const paymentPublicKey = () => {
  if (override) return override.info.mode === 'not_configured' ? null : 'TEST-public-key-for-tests';
  return env().MERCADOPAGO_PUBLIC_KEY ?? null;
};

/** Apenas para testes: troca o gateway (use null para restaurar). */
export function setPaymentGatewayForTests(gateway: PaymentGateway | null) { override = gateway; cached = null; }
