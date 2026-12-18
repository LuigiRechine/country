import type { GatewayResult, PaymentGateway } from '@/lib/payments/gateway';

const notConfigured = (): GatewayResult<never> => ({
  ok: false,
  code: 'NOT_CONFIGURED',
  message: 'O pagamento online não está configurado neste servidor.',
  retryable: false,
});

/**
 * Gateway PROVISÓRIO: usado quando não há credencial. Nunca simula sucesso; o pedido continua
 * pelo fluxo do WhatsApp (RN-013).
 */
export class NotConfiguredPaymentGateway implements PaymentGateway {
  readonly info = { name: 'not-configured', mode: 'not_configured' } as const;
  async createOrder() { return notConfigured(); }
  async getOrder() { return notConfigured(); }
  async cancelOrder() { return notConfigured(); }
}
