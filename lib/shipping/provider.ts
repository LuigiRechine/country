// Contrato dos provedores de frete (cálculo por CEP). Mesma ideia dos adaptadores do ERP:
// o checkout depende só desta interface; trocar o provedor não exige mexer em telas ou rotas.
import type { ShippingRequest } from '@/lib/shipping';

export interface ShippingOption {
  id: string;
  carrier: string | null;
  /** Modalidade (ex.: "econômica"), conforme informada pelo provedor. */
  service: string;
  /** Nulo quando o provedor não informou valor. */
  priceCents: number | null;
  /** Prazo estimado em dias, SOMENTE se o provedor informar. */
  estimatedDays: { min: number; max: number } | null;
}

export type ShippingProviderErrorCode =
  | 'NOT_CONFIGURED'          // nenhuma tarifa/provedor configurado
  | 'MISSING_DATA'            // faltam peso, dimensões ou CEP
  | 'UNSUPPORTED_DESTINATION' // o provedor não atende o CEP
  | 'UNAVAILABLE';            // falha temporária

export type ShippingProviderResult =
  | { ok: true; options: ShippingOption[] }
  | { ok: false; code: ShippingProviderErrorCode; message: string; missing?: string[]; retryable: boolean };

export interface ShippingProviderInfo {
  name: string;
  /** `not_configured`: sem tarifa real. `flat_rate`: valor fixo configurado. `live`: provedor real. */
  mode: 'not_configured' | 'flat_rate' | 'live';
}

export interface ShippingProvider {
  readonly info: ShippingProviderInfo;
  quote(request: ShippingRequest): Promise<ShippingProviderResult>;
}
