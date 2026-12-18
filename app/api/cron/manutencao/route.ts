import { ok, route } from '@/lib/api/http';
import { runMaintenance } from '@/lib/services/maintenance-service';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * GET /api/cron/manutencao — rotina automática (ver vercel.json). Exige `Authorization: Bearer
 * <CRON_SECRET>`, que a Vercel envia sozinha. Pode ser repetida sem efeito colateral.
 */
export const GET = route('cron', async (_request, { requestId }) => ok(await runMaintenance({ limit: 50 }), requestId));
