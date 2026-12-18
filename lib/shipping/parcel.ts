// Monta o pacote enviado ao provedor de frete. Regra da loja (2026-12-18): todo pedido usa o pacote
// padrão do contrato (STANDARD_ORDER_PACKAGE), qualquer que seja o conteúdo. Só se ele for
// desligado (null) vale a regra abaixo: todos os itens do
// pedido vão numa caixa só — soma os pesos e usa a maior caixa (por volume) entre os itens.
// Cada item usa o peso e as medidas próprios do produto, se cadastrados; senão a caixa padrão
// da categoria. Faltando qualquer dado, nada é estimado: devolve o que falta.
import { SHIPPING_PACKAGES, STANDARD_ORDER_PACKAGE, type ShippingPackage } from '@/config/shipping-packages';
import type { ShippingItem } from '@/lib/shipping';

export interface Parcel {
  weightGrams: number;
  lengthMm: number;
  widthMm: number;
  heightMm: number;
}

export type ParcelResult =
  | { ok: true; parcel: Parcel }
  | { ok: false; missing: string[] };

function packageFor(item: ShippingItem): ShippingPackage | null {
  const own = [item.weightGrams, item.lengthMm, item.widthMm, item.heightMm];
  if (own.every((v) => v !== null && v > 0)) {
    return { weightGrams: item.weightGrams!, lengthMm: item.lengthMm!, widthMm: item.widthMm!, heightMm: item.heightMm! };
  }
  return (item.category && SHIPPING_PACKAGES[item.category]) || null;
}

export function buildParcel(items: ShippingItem[] | undefined, standard: ShippingPackage | null = STANDARD_ORDER_PACKAGE): ParcelResult {
  if (!items?.length) return { ok: false, missing: ['items'] };
  if (standard) return { ok: true, parcel: { ...standard } };
  const missing = new Set<string>();
  let weightGrams = 0;
  let largest: ShippingPackage | null = null;
  for (const item of items) {
    const pkg = packageFor(item);
    if (!pkg) { missing.add(item.category ? `package:${item.category}` : 'package'); continue; }
    weightGrams += pkg.weightGrams * item.quantity;
    const volume = (p: ShippingPackage) => p.lengthMm * p.widthMm * p.heightMm;
    if (!largest || volume(pkg) > volume(largest)) largest = pkg;
  }
  if (missing.size || !largest) return { ok: false, missing: [...missing] };
  return { ok: true, parcel: { weightGrams, lengthMm: largest.lengthMm, widthMm: largest.widthMm, heightMm: largest.heightMm } };
}
