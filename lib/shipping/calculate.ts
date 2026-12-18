// Cálculo de frete no SERVIDOR: aplica a regra comercial e, abaixo do limite de frete grátis,
// consulta o provedor de frete ativo.
import { STORE } from '@/config/store';
import { COMMERCE, SHIPPING_SERVICES } from '@/config/commerce';
import { normalizeCep, qualifiesForFreeShipping, type ShippingQuote, type ShippingRequest } from '@/lib/shipping';
import type { ShippingOption, ShippingProvider } from '@/lib/shipping/provider';
import { getShippingProvider } from '@/lib/shipping/registry';
import { buildParcel } from '@/lib/shipping/parcel';
import { STANDARD_ORDER_PACKAGE, type ShippingPackage } from '@/config/shipping-packages';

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
  /** Modalidade aplicada (ex.: `pac`); nula com frete pendente. */
  serviceId: string | null;
  /** O cliente pediu uma modalidade que não está disponível para este envio. */
  requestedServiceUnavailable: boolean;
  /** Só existe se o provedor informou. */
  estimatedDays: { min: number; max: number } | null;
  options: ShippingOption[];
  pendingReason: ShippingPendingReason | null;
  /** Dados que faltam para um provedor real calcular (ex.: peso dos produtos). */
  missingData: string[];
}

/**
 * Lista o que falta para um provedor real calcular. O pacote segue a mesma regra do provedor
 * (buildParcel): com o pacote padrão do contrato, peso e medidas dos produtos não fazem falta.
 */
export function missingShippingData(request: ShippingRequest, standard: ShippingPackage | null = STANDARD_ORDER_PACKAGE): string[] {
  const missing = new Set<string>();
  if (!request.destinationCep) missing.add('destinationCep');
  if (request.items?.length) {
    const parcel = buildParcel(request.items, standard);
    if (!parcel.ok) parcel.missing.forEach((m) => missing.add(m));
  }
  return [...missing];
}

export async function calculateShipping(
  request: ShippingRequest,
  provider: ShippingProvider = getShippingProvider(),
): Promise<ShippingCalculation> {
  const missingData = missingShippingData(request);
  const base = { options: [] as ShippingOption[], service: null, serviceId: null, estimatedDays: null, missingData, requestedServiceUnavailable: false };

  // Regra comercial: frete grátis (só PAC, só Sul/Sudeste/Centro-Oeste) não consulta o provedor.
  if (qualifiesForFreeShipping(request.subtotalCents, request.destinationState)) {
    const pac = SHIPPING_SERVICES.find((s) => s.id === COMMERCE.freeShippingServiceId)!;
    const option: ShippingOption = { id: pac.id, carrier: 'Correios', service: pac.name, priceCents: 0, estimatedDays: null };
    return {
      ...base, options: [option], service: pac.name, serviceId: pac.id, quote: { status: 'free', amountCents: 0 },
      decidedBy: 'free-shipping-rule', pendingReason: null,
      requestedServiceUnavailable: Boolean(request.serviceId && request.serviceId !== pac.id),
    };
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
    const requested = request.serviceId ? priced.find((o) => o.id === request.serviceId) : undefined;
    const best = requested ?? priced[0];
    if (best) {
      return {
        ...base, options: priced, quote: { status: 'paid', amountCents: best.priceCents },
        decidedBy: provider.info.name, service: best.service, serviceId: best.id, estimatedDays: best.estimatedDays, pendingReason: null,
        requestedServiceUnavailable: Boolean(request.serviceId && !requested),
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
