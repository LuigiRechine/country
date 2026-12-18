'use server';

import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth/dal';
import { isAppError } from '@/lib/errors';
import { reportError } from '@/lib/monitoring';
import { sendNoticesAfterResponse } from '@/lib/services/maintenance-service';
import {
  cardPaymentSchema, payWithCard, refreshPaymentForUser, startPixPayment, type PaymentPanel,
} from '@/lib/services/online-payment-service';

export type PaymentActionResult =
  | { ok: true; panel: PaymentPanel }
  | { ok: false; code: string; error: string };

const orderCode = z.string().regex(/^EC-[A-Z0-9]{8}$/);

async function run(code: unknown, fn: (userId: string, code: string) => Promise<PaymentPanel>): Promise<PaymentActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, code: 'UNAUTHENTICATED', error: 'Entre na sua conta para continuar.' };
  const parsed = orderCode.safeParse(code);
  if (!parsed.success) return { ok: false, code: 'ORDER_NOT_FOUND', error: 'Pedido não encontrado.' };
  try {
    const panel = await fn(user.id, parsed.data);
    if (panel.paymentStatus === 'APPROVED') sendNoticesAfterResponse();
    return { ok: true, panel };
  } catch (error) {
    if (isAppError(error)) return { ok: false, code: error.code, error: error.message };
    await reportError('pagamento', error);
    return { ok: false, code: 'INTERNAL_ERROR', error: 'Não foi possível concluir agora. Tente novamente.' };
  }
}

/** Gera (ou reaproveita) o Pix do pedido. O valor vem do pedido gravado, nunca do navegador. */
export async function startPixPaymentAction(code: unknown) {
  return run(code, startPixPayment);
}

/** Paga com cartão usando o token do formulário seguro. Nenhum dado de cartão é gravado. */
export async function payWithCardAction(code: unknown, input: unknown) {
  const parsed = cardPaymentSchema.safeParse(input);
  if (!parsed.success) {
    const onlyCredit = parsed.error.issues.some((i) => i.path[0] === 'paymentTypeId');
    return {
      ok: false as const,
      code: onlyCredit ? 'CARD_TYPE_NOT_ALLOWED' : 'INVALID_CARD_DATA',
      error: onlyCredit ? 'Aceitamos somente cartão de crédito.' : 'Dados do pagamento inválidos. Confira e tente novamente.',
    };
  }
  return run(code, (userId, c) => payWithCard(userId, c, parsed.data));
}

/** Consulta a situação do pagamento (a fonte é o serviço de pagamento, não o navegador). */
export async function refreshPaymentAction(code: unknown) {
  return run(code, refreshPaymentForUser);
}
