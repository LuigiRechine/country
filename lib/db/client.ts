import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@/generated/prisma/client';

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createClient() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL não está definida.');
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

function getClient() {
  // Criado só no primeiro uso: o build do Next.js não precisa de banco de dados.
  globalForPrisma.prisma ??= createClient();
  return globalForPrisma.prisma;
}

/** Cliente único do Prisma, reaproveitado entre requisições e recarregamentos do desenvolvimento. */
export const prisma = new Proxy({} as PrismaClient, {
  get: (_target, property) => {
    const client = getClient();
    const value = Reflect.get(client, property, client);
    return typeof value === 'function' ? value.bind(client) : value;
  },
});
