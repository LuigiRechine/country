import { after } from 'next/server';
import { prisma } from '@/lib/db/client';
import { dispatchNotifications } from '@/lib/services/notification-service';
import { expireOverdueOrders } from '@/lib/services/order-expiry-service';

/** Rotina completa: pedidos vencidos, avisos pendentes e limpeza de registros que já venceram. */
export async function runMaintenance({ limit = 50 }: { limit?: number } = {}) {
  const orders = await expireOverdueOrders({ limit });
  const notifications = await dispatchNotifications({ limit });
  const now = new Date();
  const [sessions, resetTokens] = await Promise.all([
    prisma.session.deleteMany({ where: { expiresAt: { lt: now } } }),
    prisma.passwordResetToken.deleteMany({ where: { expiresAt: { lt: now } } }),
  ]);
  return { orders, notifications, cleaned: { sessions: sessions.count, resetTokens: resetTokens.count } };
}

/**
 * Executa algo depois de responder ao cliente, sem atrasar nem derrubar a resposta. Fora de uma
 * requisição (testes, scripts) não faz nada: a rotina automática cuida do que ficou pendente.
 */
export function afterResponse(label: string, job: () => Promise<unknown>) {
  try {
    after(async () => {
      try { await job(); } catch (error) { console.error(`[depois da resposta] ${label}`, error instanceof Error ? error.name : 'erro'); }
    });
  } catch { /* sem requisição em andamento */ }
}

/** Envia logo os avisos que a ação acabou de colocar na fila. */
export const sendNoticesAfterResponse = () => afterResponse('avisos', () => dispatchNotifications());
/** Aproveita o acesso para também cancelar pedidos vencidos (a rotina diária é a garantia). */
export const maintainAfterResponse = () => afterResponse('manutenção', () => runMaintenance({ limit: 20 }));
