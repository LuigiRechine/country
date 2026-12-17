import { route, readJson } from '@/lib/api/http';
import { resultResponse } from '@/lib/services/erp-http';
import { getErpStock } from '@/lib/services/erp-sync-service';

export const dynamic = 'force-dynamic';

/** GET ?sku=A&sku=B (ou erpVariantId=...) : consulta disponibilidade no ERP. */
export const GET = route('internal', async (request, { requestId }) => {
  const params = new URL(request.url).searchParams;
  const items = [
    ...params.getAll('sku').map((sku) => ({ sku })),
    ...params.getAll('erpVariantId').map((erpVariantId) => ({ erpVariantId })),
  ];
  const { result } = await getErpStock({ items });
  return resultResponse(result, requestId);
});

/** POST { items: [{ sku | erpVariantId | erpProductId }] } */
export const POST = route('internal', async (request, { requestId }) => {
  const { result } = await getErpStock(await readJson(request));
  return resultResponse(result, requestId);
});
