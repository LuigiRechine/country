import { route, readJson, ok, fail, ERP_HTTP } from '@/lib/api/http';
import { getErpAdapter } from '@/lib/erp';
import { applyInboundEvent } from '@/lib/services/erp-sync-service';
import { sendNoticesAfterResponse } from '@/lib/services/maintenance-service';

export const dynamic = 'force-dynamic';

/**
 * POST : recebe atualizações do ERP (pedido aceito, mudança de status, cancelamento, estoque).
 * Autenticação: Authorization: Bearer ERP_INBOUND_TOKEN. Cada evento é processado uma única
 * vez (eventId). O corpo é traduzido para o formato canônico pelo adaptador ativo.
 */
export const POST = route('erp-inbound', async (request, { requestId }) => {
  const parsed = getErpAdapter().parseInbound(await readJson(request));
  if (!parsed.ok) {
    const [status, code] = ERP_HTTP[parsed.code];
    return fail(status, code, parsed.message, requestId, parsed.details);
  }
  const results = [];
  for (const event of parsed.data) results.push(await applyInboundEvent(event));
  sendNoticesAfterResponse();
  return ok({ results }, requestId);
});
