import { fail, ok, ERP_HTTP } from '@/lib/api/http';
import type { ErpOutcome } from '@/lib/services/erp-sync-service';
import type { ErpResult } from '@/lib/erp/contracts';

/** Converte o resultado de um serviço do ERP em resposta HTTP padronizada. */
export function outcomeResponse(outcome: ErpOutcome, requestId: string) {
  if (outcome.ok) return ok(outcome, requestId);
  if (outcome.erp.result === 'not_connected') {
    return fail(503, 'ERP_NOT_CONNECTED', outcome.erp.message ?? 'Nenhum ERP conectado.', requestId, { order: outcome.order, erp: outcome.erp });
  }
  return fail(502, 'ERP_FAILED', outcome.erp.message ?? 'O ERP não concluiu a operação.', requestId, { order: outcome.order, erp: outcome.erp });
}

export function resultResponse<T>(result: ErpResult<T>, requestId: string) {
  if (result.ok) return ok(result.data, requestId);
  const [status, code] = ERP_HTTP[result.code];
  return fail(status, code, result.message, requestId, result.details);
}
