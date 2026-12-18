import { z } from 'zod';
import { route, readJson, ok } from '@/lib/api/http';
import { prisma } from '@/lib/db/client';
import { outcomeResponse } from '@/lib/services/erp-http';
import { submitOrderToErp } from '@/lib/services/erp-sync-service';

export const dynamic = 'force-dynamic';

const listSchema = z.object({
  erpStatus: z.enum(['NOT_SENT', 'QUEUED', 'SENT', 'FAILED']).optional(),
  paymentStatus: z.enum(['PENDING', 'IN_PROCESS', 'APPROVED', 'REJECTED', 'CANCELLED', 'REFUNDED']).optional(),
  shippingStatus: z.enum(['FREE', 'PAID', 'PENDING_QUOTE']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

/** GET : lista pedidos do site com seus três status e o status do frete (ex.: ?shippingStatus=PENDING_QUOTE). */
export const GET = route('internal', async (request, { requestId }) => {
  const q = listSchema.parse(Object.fromEntries(new URL(request.url).searchParams));
  const where = { ...(q.erpStatus ? { erpStatus: q.erpStatus } : {}), ...(q.paymentStatus ? { paymentStatus: q.paymentStatus } : {}), ...(q.shippingStatus ? { shippingStatus: q.shippingStatus } : {}) };
  const [items, total] = await Promise.all([
    prisma.order.findMany({
      where, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize,
      select: { id: true, code: true, status: true, paymentStatus: true, erpStatus: true, erpOrderId: true, shippingStatus: true, totalCents: true, createdAt: true },
    }),
    prisma.order.count({ where }),
  ]);
  return ok({ items, page: q.page, pageSize: q.pageSize, total }, requestId);
});

const submitSchema = z.object({ orderId: z.string().min(1).optional(), orderCode: z.string().min(1).optional() })
  .refine((v) => v.orderId || v.orderCode, { message: 'Informe orderId ou orderCode.' });

/** POST { orderId | orderCode } : envia o pedido ao ERP (somente com pagamento aprovado; idempotente). */
export const POST = route('internal', async (request, { requestId }) => {
  const body = submitSchema.parse(await readJson(request));
  return outcomeResponse(await submitOrderToErp((body.orderId ?? body.orderCode)!), requestId);
});
