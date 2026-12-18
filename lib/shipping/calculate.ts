// Cálculo de frete no SERVIDOR: aplica a regra comercial e, abaixo do limite de frete grátis,
// consulta o provedor de frete ativo.
import { STORE } from '@/config/store';
import { normalizeCep, quoteShipping, type ShippingQuote, type ShippingRequest } from '@/lib/shipping';
import type { ShippingOption, ShippingProvider } from '@/lib/shipping/provider';
import { getShippingProvider } from '@/lib/shipping/registry';

export type ShippingPendingReason =
  | 'NO_RATE_CONFIGURED'
  | 'MISSING_DATA'
  | 'UNSUPPORTED_DESTINATION'
  | 'PROVIDER_UNAVAILABLE';

export interface ShippingCalculation {
  quote: ShippingQuote;
  /** Quem definiu o valor: `free-shipping-rule` ou o nome do provedor. */
  decidedBy: string;
  service: string | null;
  /** Só existe se o provedor informou. */
  estimatedDays: { min: number; max: number } | null;
  options: ShippingOption[];
  pendingReason: ShippingPendingReason | null;
  /** Dados que faltam para um provedor real calcular (ex.: peso dos produtos). */
  missingData: string[];
}

/** Lista o que falta no catálogo para um provedor real calcular por peso e dimensões. */
export function missingShippingData(request: ShippingRequest): string[] {
  const missing = new Set<string>();
  if (!request.destinationCep) missing.add('destinationCep');
  for (const item of request.items ?? []) {
    if (item.weightGrams === null) missing.add('weight');
    if (item.lengthMm === null || item.widthMm === null || item.heightMm === null) missing.add('dimensions');
  }
  return [...missing];
}

export async function calculateShipping(
  request: ShippingRequest,
  provider: ShippingProvider = getShippingProvider(),
): Promise<ShippingCalculation> {
  const missingData = missingShippingData(request);
  const base = { options: [] as ShippingOption[], service: null, estimatedDays: null, missingData };

  // Regra comercial: frete grátis não depende do provedor.
  if (quoteShipping({ subtotalCents: request.subtotalCents }, null).status === 'free') {
    return { ...base, quote: { status: 'free', amountCents: 0 }, decidedBy: 'free-shipping-rule', pendingReason: null };
  }

  const normalized: ShippingRequest = {
    ...request,
    originCep: normalizeCep(request.originCep ?? STORE.address.cep),
    destinationCep: request.destinationCep ? normalizeCep(request.destinationCep) : undefined,
  };

  let result;
  try {
    result = await provider.quote(normalized);
  } catch {
    result = { ok: false as const, code: 'UNAVAILABLE' as const, message: 'Falha no provedor de frete.', retryable: true };
  }

  if (result.ok) {
    const priced = result.options
      .filter((o): o is ShippingOption & { priceCents: number } => o.priceCents !== null)
      .sort((a, b) => a.priceCents - b.priceCents);
    const best = priced[0];
    if (best) {
      return {
        ...base, options: result.options, quote: { status: 'paid', amountCents: best.priceCents },
        decidedBy: provider.info.name, service: best.service, estimatedDays: best.estimatedDays, pendingReason: null,
      };
    }
  }

  const code = result.ok ? 'NOT_CONFIGURED' : result.code;
  const reason: ShippingPendingReason =
    code === 'MISSING_DATA' ? 'MISSING_DATA'
    : code === 'UNSUPPORTED_DESTINATION' ? 'UNSUPPORTED_DESTINATION'
    : code === 'UNAVAILABLE' ? 'PROVIDER_UNAVAILABLE'
    : 'NO_RATE_CONFIGURED';
  return {
    ...base, quote: { status: 'pending', amountCents: null }, decidedBy: provider.info.name,
    pendingReason: reason,
    missingData: result.ok || !result.missing ? missingData : [...new Set([...missingData, ...result.missing])],
  };
}
