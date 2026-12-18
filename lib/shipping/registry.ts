import { COMMERCE } from '@/config/commerce';
import type { ShippingProvider } from '@/lib/shipping/provider';
import { FlatRateShippingProvider } from '@/lib/shipping/providers/flat-rate';
import { NotConfiguredShippingProvider } from '@/lib/shipping/providers/not-configured';

let override: ShippingProvider | null = null;

/**
 * Provedor ativo. Hoje: tarifa fixa SE a loja configurou uma; senão o provedor "sem tarifa".
 * Para um provedor real (Correios, Melhor Envio etc.): criar a classe em ./providers/,
 * implementar `ShippingProvider` e escolhê-la aqui.
 */
export function getShippingProvider(): ShippingProvider {
  if (override) return override;
  return COMMERCE.paidShippingFeeCents === null
    ? new NotConfiguredShippingProvider()
    : new FlatRateShippingProvider(COMMERCE.paidShippingFeeCents);
}

/** Apenas para testes. */
export const setShippingProviderForTests = (provider: ShippingProvider | null) => { override = provider; };
