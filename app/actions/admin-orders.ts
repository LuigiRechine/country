'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireAdmin } from '@/lib/auth/dal';
import { isAppError } from '@/lib/errors';
import type { ErpOutcome } from '@/lib/services/erp-sync-service';
import { maintainAfterResponse } from '@/lib/services/maintenance-service';
import { cancelOrderByAdmin, resendOrderToErp, validateOrder } from '@/lib/services/admin-order-service';

export interface AdminActionState {
  ok?: boolean;
  /** Mensagem para o lojista (sucesso, aviso ou erro). */
  message?: string;
  tone?: 'success' | 'warning' | 'danger';
}

const codeSchema = z.string().trim().regex(/^EC-[A-Z0-9]{8}$/, 'Código de pedido inválido.');
const reasonSchema = z.string().trim().min(5, 'Descreva o motivo (mínimo de 5 caracteres).').max(300, 'Motivo muito longo (máximo de 300 caracteres).');

function refresh(code: string) {
  revalidatePath('/painel', 'layout');
  revalidatePath(`/painel/pedidos/${code}`);
  revalidatePath(`/pedidos/${code}`);
  maintainAfterResponse();
}

/** Traduz o resultado do envio ao sistema da loja para o lojista. */
function erpMessage(outcome: ErpOutcome, validated: boolean): AdminActionState {
  const prefix = validated ? 'Venda validada. ' : '';
  switch (outcome.erp.result) {
    case 'sent':
    case 'already_sent':
      return { ok: true, tone: 'success', message: `${prefix}Pedido enviado ao sistema da loja.` };
    case 'not_connected':
      return { ok: true, tone: 'warning', message: `${prefix}O sistema da loja ainda não está conectado ao site: o envio ficou pendente e pode ser repetido depois.` };
    default:
      return { ok: false, tone: 'danger', message: `${prefix}O sistema da loja não aceitou o pedido agora${outcome.erp.message ? ` (${outcome.erp.message})` : ''}. Tente enviar de novo em alguns minutos.` };
  }
}

async function run(fn: () => Promise<AdminActionState>): Promise<AdminActionState> {
  try {
    return await fn();
  } catch (error) {
    if (isAppError(error)) return { ok: false, tone: 'danger', message: error.message };
    throw error;
  }
}

export async function validateOrderAction(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const admin = await requireAdmin();
  const code = codeSchema.safeParse(formData.get('code'));
  if (!code.success) return { ok: false, tone: 'danger', message: 'Código de pedido inválido.' };
  return run(async () => {
    const outcome = await validateOrder(code.data, { id: admin.id, name: admin.name });
    refresh(code.data);
    return erpMessage(outcome, true);
  });
}

export async function resendOrderAction(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  await requireAdmin();
  const code = codeSchema.safeParse(formData.get('code'));
  if (!code.success) return { ok: false, tone: 'danger', message: 'Código de pedido inválido.' };
  return run(async () => {
    const outcome = await resendOrderToErp(code.data);
    refresh(code.data);
    return erpMessage(outcome, false);
  });
}

export async function cancelOrderAction(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const admin = await requireAdmin();
  const code = codeSchema.safeParse(formData.get('code'));
  if (!code.success) return { ok: false, tone: 'danger', message: 'Código de pedido inválido.' };
  const reason = reasonSchema.safeParse(formData.get('reason') ?? '');
  if (!reason.success) return { ok: false, tone: 'danger', message: reason.error.issues[0].message };
  return run(async () => {
    const { outcome, refundNeeded } = await cancelOrderByAdmin(code.data, reason.data, { id: admin.id, name: admin.name });
    refresh(code.data);
    const parts = ['Pedido cancelado.'];
    if (refundNeeded) parts.push('O pagamento já tinha sido aprovado: faça o reembolso no painel do Mercado Pago, porque ele não é feito automaticamente.');
    if (outcome.erp.result === 'not_connected' || outcome.erp.result === 'failed') parts.push('O aviso de cancelamento ao sistema da loja ficou pendente.');
    return { ok: true, tone: refundNeeded || !outcome.ok ? 'warning' : 'success', message: parts.join(' ') };
  });
}
