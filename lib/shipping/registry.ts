import { COMMERCE } from '@/config/commerce';
import { env } from '@/lib/env';
import type { ShippingProvider } from '@/lib/shipping/provider';
import { CorreiosShippingProvider } from '@/lib/shipping/providers/correios';
import { FlatRateShippingProvider } from '@/lib/shipping/providers/flat-rate';
import { NotConfiguredShippingProvider } from '@/lib/shipping/providers/not-configured';

let override: ShippingProvider | null = null;
let cached: ShippingProvider | null = null;

/**
 * Provedor ativo (somente no servidor): Correios, se as credenciais estiverem configuradas;
 * senão a tarifa fixa, se a loja definir uma; senão o provedor "sem tarifa" (frete a calcular).
 */
export function getShippingProvider(): ShippingProvider {
  if (override) return override;
  cached ??= (() => {
    const e = env();
    if (e.CORREIOS_USUARIO && e.CORREIOS_CODIGO_ACESSO && e.CORREIOS_CARTAO_POSTAGEM) {
      return new CorreiosShippingProvider({
        user: e.CORREIOS_USUARIO, accessCode: e.CORREIOS_CODIGO_ACESSO, postingCard: e.CORREIOS_CARTAO_POSTAGEM,
        contract: e.CORREIOS_CONTRATO, dr: e.CORREIOS_DR, baseUrl: e.CORREIOS_API_BASE_URL, timeoutMs: e.CORREIOS_TIMEOUT_MS,
        serviceCodes: { pac: e.CORREIOS_SERVICO_PAC, sedex: e.CORREIOS_SERVICO_SEDEX },
      });
    }
    return COMMERCE.paidShippingFeeCents === null
      ? new NotConfiguredShippingProvider()
      : new FlatRateShippingProvider(COMMERCE.paidShippingFeeCents);
  })();
  return cached;
}

/** Apenas para testes. */
export const setShippingProviderForTests = (provider: ShippingProvider | null) => { override = provider; cached = null; };
