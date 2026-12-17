import { Prisma } from '@/generated/prisma/client';

/** Violação de restrição única (código P2002 do Prisma). */
export const isUniqueViolation = (e: unknown) =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';
