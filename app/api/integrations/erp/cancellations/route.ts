import { z } from 'zod';
import { route, readJson } from '@/lib/api/http';
import { outcomeResponse } from '@/lib/services/erp-http';
import { cancelOrder } from '@/lib/services/erp-sync-service';
import { sendNoticesAfterResponse } from '@/lib/services/maintenance-service';

export const dynamic = 'force-dynamic';

const schema = z.object({
  orderId: z.string().min(1).optional(),
  orderCode: z.string().min(1).optional(),
  reason: z.string().trim().min(3).max(300),
}).refine((v) => v.orderId || v.orderCode, { message: 'Informe orderId ou orderCode.' });

/** POST { orderId | orderCode, reason } : cancela no site e comunica o ERP quando o pedido já está lá. */
export const POST = route('internal', async (request, { requestId }) => {
  const body = schema.parse(await readJson(request));
  const outcome = await cancelOrder((body.orderId ?? body.orderCode)!, body.reason);
  sendNoticesAfterResponse();
  return outcomeResponse(outcome, requestId);
});
