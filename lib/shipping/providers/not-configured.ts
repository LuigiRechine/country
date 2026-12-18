import type { ShippingProvider, ShippingProviderResult } from '@/lib/shipping/provider';

/**
 * PROVEDOR PROVISÓRIO — SEM TARIFA REAL.
 * Existe para deixar explícito que nenhuma tarifa foi configurada: não devolve opção alguma,
 * jamais um valor "de exemplo". O frete fica pendente até haver tarifa ou provedor real.
 */
export class NotConfiguredShippingProvider implements ShippingProvider {
  readonly info = { name: 'not-configured', mode: 'not_configured' } as const;

  async quote(): Promise<ShippingProviderResult> {
    return {
      ok: false,
      code: 'NOT_CONFIGURED',
      message: 'Nenhuma tarifa de frete foi configurada.',
      retryable: false,
    };
  }
}
