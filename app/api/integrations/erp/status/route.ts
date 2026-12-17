import { route, ok } from '@/lib/api/http';
import { env } from '@/lib/env';
import { getErpAdapter } from '@/lib/erp';

export const dynamic = 'force-dynamic';

/** Informa qual adaptador está ativo e quais variáveis estão configuradas (sem revelar valores). */
export const GET = route('internal', async (_req, { requestId }) => {
  const e = env();
  return ok({
    adapter: getErpAdapter().info,
    realIntegration: 'pending',
    configured: { internalApiToken: Boolean(e.INTERNAL_API_TOKEN), erpInboundToken: Boolean(e.ERP_INBOUND_TOKEN) },
  }, requestId);
});
