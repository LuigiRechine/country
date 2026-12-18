import type { Prisma } from '@/generated/prisma/client';

/**
 * Trava a linha do pedido até o fim da transação. Toda mudança de situação (pagamento,
 * cancelamento, prazo vencido) passa por aqui e relê o pedido DEPOIS da trava, para que um
 * cancelamento e uma aprovação simultâneos nunca se sobrescrevam.
 */
export const lockOrder = (tx: Prisma.TransactionClient, orderId: string) =>
  tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${orderId} FOR UPDATE`;
