import { route, readJson, ok } from '@/lib/api/http';
import { erpOrderUpdateSchema } from '@/lib/erp/contracts';
import { outcomeResponse } from '@/lib/services/erp-http';
import { getOrderErpState, updateOrderInErp } from '@/lib/services/erp-sync-service';

export const dynamic = 'force-dynamic';

/** GET : situação local do pedido (pedido, pagamento e ERP) e, se existir no ERP, a consulta remota. */
export const GET = route<{ id: string }>('internal', async (_req, { params, requestId }) =>
  ok(await getOrderErpState(params.id), requestId));

/** PATCH { type: 'payment_status' | 'shipping_address' | 'note', ... } : envia atualização ao ERP. */
export const PATCH = route<{ id: string }>('internal', async (request, { params, requestId }) =>
  outcomeResponse(await updateOrderInErp(params.id, erpOrderUpdateSchema.parse(await readJson(request))), requestId));
