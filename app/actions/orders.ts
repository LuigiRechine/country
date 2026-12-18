'use server';

import { getCurrentUser } from '@/lib/auth/dal';
import { isAppError } from '@/lib/errors';
import { createOrderSchema } from '@/lib/validation/order';
import { createOrder, quoteOrder, type OrderQuote } from '@/lib/services/order-service';
import { prisma } from '@/lib/db/client';
import { quoteOrderSchema } from '@/lib/validation/order';
import { maintainAfterResponse } from '@/lib/services/maintenance-service';
import { reportError } from '@/lib/monitoring';

export type CreateOrderResult =
  | { ok: true; code: string; duplicate: boolean }
  | { ok: false; error: string; code?: string; details?: unknown };

/** Registra o pedido do usuário logado. Preços e frete são recalculados no servidor. */
export async function createOrderAction(input: unknown): Promise<CreateOrderResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, code: 'UNAUTHENTICATED', error: 'Entre na sua conta para finalizar o pedido.' };
  const parsed = createOrderSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: 'INVALID_REQUEST', error: parsed.error.issues[0]?.message ?? 'Dados do pedido inválidos.' };
  try {
    const { order, duplicate } = await createOrder(user.id, parsed.data);
    maintainAfterResponse();
    return { ok: true, code: order.code, duplicate };
  } catch (error) {
    if (isAppError(error)) return { ok: false, code: error.code, error: error.message, details: error.details };
    await reportError('criar pedido', error);
    return { ok: false, code: 'INTERNAL_ERROR', error: 'Não foi possível registrar o pedido. Tente novamente.' };
  }
}

export type QuoteOrderResult =
  | { ok: true; quote: OrderQuote }
  | { ok: false; error: string; code?: string; details?: unknown };

/**
 * Prévia dos valores do checkout, calculada pelo servidor com a MESMA função que cria o
 * pedido. O cliente nunca envia preço, desconto ou frete: só produtos, quantidades, forma de
 * pagamento e o endereço escolhido (que precisa ser dele).
 */
export async function quoteOrderAction(input: unknown): Promise<QuoteOrderResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, code: 'UNAUTHENTICATED', error: 'Entre na sua conta para continuar.' };
  const parsed = quoteOrderSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: 'INVALID_REQUEST', error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' };
  try {
    const address = parsed.data.addressId
      ? await prisma.address.findFirst({ where: { id: parsed.data.addressId, userId: user.id }, select: { cep: true, state: true } })
      : null;
    const quote = await quoteOrder({
      items: parsed.data.items, paymentMethod: parsed.data.paymentMethod, installments: parsed.data.installments,
      destinationCep: address?.cep, destinationState: address?.state, shippingServiceId: parsed.data.shippingServiceId,
    });
    return { ok: true, quote };
  } catch (error) {
    if (isAppError(error)) return { ok: false, code: error.code, error: error.message, details: error.details };
    await reportError('calcular valores', error);
    return { ok: false, code: 'INTERNAL_ERROR', error: 'Não foi possível calcular os valores agora.' };
  }
}
