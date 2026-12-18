import type { ShippingProvider, ShippingProviderResult } from '@/lib/shipping/provider';

/** Tarifa única configurada pela loja (COMMERCE.paidShippingFeeCents). Só existe com valor real. */
export class FlatRateShippingProvider implements ShippingProvider {
  readonly info = { name: 'flat-rate', mode: 'flat_rate' } as const;

  constructor(private readonly feeCents: number) {
    if (!Number.isInteger(feeCents) || feeCents < 0) throw new Error('Tarifa de frete inválida.');
  }

  async quote(): Promise<ShippingProviderResult> {
    return {
      ok: true,
      options: [{ id: 'flat-rate', carrier: null, service: 'Tarifa única', priceCents: this.feeCents, estimatedDays: null }],
    };
  }
}
