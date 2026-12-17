'use server';

import { getCurrentUser } from '@/lib/auth/dal';
import { isAppError } from '@/lib/errors';
import { createOrderSchema } from '@/lib/validation/order';
import { createOrder } from '@/lib/services/order-service';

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
    return { ok: true, code: order.code, duplicate };
  } catch (error) {
    if (isAppError(error)) return { ok: false, code: error.code, error: error.message, details: error.details };
    console.error('[orders] erro ao criar pedido', error);
    return { ok: false, code: 'INTERNAL_ERROR', error: 'Não foi possível registrar o pedido. Tente novamente.' };
  }
}
