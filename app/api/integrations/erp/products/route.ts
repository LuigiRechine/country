import { route } from '@/lib/api/http';
import { resultResponse } from '@/lib/services/erp-http';
import { listErpProducts } from '@/lib/services/erp-sync-service';

export const dynamic = 'force-dynamic';

/** GET ?search=&page=&pageSize=&updatedSince= : consulta produtos no ERP (via adaptador). */
export const GET = route('internal', async (request, { requestId }) => {
  const query = Object.fromEntries(new URL(request.url).searchParams);
  const { result } = await listErpProducts(query);
  return resultResponse(result, requestId);
});
