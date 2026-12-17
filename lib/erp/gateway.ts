import { randomUUID } from 'node:crypto';
import { prisma } from '@/lib/db/client';
import type { ErpOperation, ErpOperationOutcome } from '@/generated/prisma/enums';
import type { Prisma } from '@/generated/prisma/client';
import type { ErpErrorCode, ErpResult } from '@/lib/erp/contracts';
import { getErpAdapter } from '@/lib/erp';
import type { ErpAdapter } from '@/lib/erp/adapter';

const OUTCOME: Record<ErpErrorCode, ErpOperationOutcome> = {
  NOT_CONNECTED: 'NOT_CONNECTED',
  INVALID_REQUEST: 'INVALID_REQUEST',
  REJECTED: 'REJECTED',
  NOT_FOUND: 'REJECTED',
  UNAVAILABLE: 'FAILED',
  UNSUPPORTED: 'FAILED',
  UNKNOWN: 'FAILED',
};

interface CallOptions<T> {
  operation: ErpOperation;
  orderId?: string;
  /** Resumo SEM dados pessoais (contagens, códigos), para o log. */
  requestSummary?: Prisma.InputJsonValue;
  summarize?: (data: T) => Prisma.InputJsonValue;
  idempotencyKey?: string;
}

/** Executa uma operação no adaptador e registra o resultado em ErpOperationLog. */
export async function callErp<T>(options: CallOptions<T>, run: (adapter: ErpAdapter, ctx: { correlationId: string; idempotencyKey?: string }) => Promise<ErpResult<T>>) {
  const adapter = getErpAdapter();
  const correlationId = randomUUID();
  const started = Date.now();
  let result: ErpResult<T>;
  try {
    result = await run(adapter, { correlationId, idempotencyKey: options.idempotencyKey });
  } catch (error) {
    result = { ok: false, code: 'UNAVAILABLE', message: error instanceof Error ? error.message : 'Falha inesperada no adaptador.', retryable: true };
  }

  await prisma.erpOperationLog.create({
    data: {
      operation: options.operation,
      outcome: result.ok ? 'SUCCESS' : OUTCOME[result.code],
      adapter: adapter.info.name,
      correlationId,
      orderId: options.orderId,
      message: result.ok ? null : result.message.slice(0, 500),
      requestSummary: options.requestSummary,
      responseSummary: result.ok && options.summarize ? options.summarize(result.data) : undefined,
      durationMs: Date.now() - started,
    },
  }).catch((error) => console.error('[erp] falha ao gravar o log da operação', error));

  return { result, correlationId, adapter: adapter.info };
}
