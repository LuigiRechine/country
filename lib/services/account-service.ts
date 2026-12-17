import { prisma } from '@/lib/db/client';
import { AppError } from '@/lib/errors';
import type { AddressInput } from '@/lib/validation/address';

export const MAX_ADDRESSES = 10;

export async function updateProfile(userId: string, data: { name: string; phone: string | null }) {
  return prisma.user.update({
    where: { id: userId },
    data,
    select: { id: true, name: true, email: true, phone: true },
  });
}

export const listAddresses = (userId: string) =>
  prisma.address.findMany({ where: { userId }, orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }] });

export async function createAddress(userId: string, input: AddressInput) {
  return prisma.$transaction(async (tx) => {
    const count = await tx.address.count({ where: { userId } });
    if (count >= MAX_ADDRESSES) {
      throw new AppError('ADDRESS_LIMIT', `Você pode cadastrar até ${MAX_ADDRESSES} endereços.`, 422);
    }
    // O primeiro endereço é sempre o padrão.
    const isDefault = input.isDefault || count === 0;
    if (isDefault) await tx.address.updateMany({ where: { userId, isDefault: true }, data: { isDefault: false } });
    return tx.address.create({ data: { ...input, isDefault, userId } });
  });
}

export async function updateAddress(userId: string, addressId: string, input: AddressInput) {
  return prisma.$transaction(async (tx) => {
    const current = await tx.address.findFirst({ where: { id: addressId, userId } });
    if (!current) throw new AppError('ADDRESS_NOT_FOUND', 'Endereço não encontrado.', 404);
    const isDefault = input.isDefault || current.isDefault;
    if (isDefault && !current.isDefault) {
      await tx.address.updateMany({ where: { userId, isDefault: true }, data: { isDefault: false } });
    }
    return tx.address.update({ where: { id: addressId }, data: { ...input, isDefault } });
  });
}

export async function deleteAddress(userId: string, addressId: string) {
  await prisma.$transaction(async (tx) => {
    const current = await tx.address.findFirst({ where: { id: addressId, userId } });
    if (!current) throw new AppError('ADDRESS_NOT_FOUND', 'Endereço não encontrado.', 404);
    await tx.address.delete({ where: { id: addressId } });
    if (current.isDefault) {
      const next = await tx.address.findFirst({ where: { userId }, orderBy: { createdAt: 'asc' } });
      if (next) await tx.address.update({ where: { id: next.id }, data: { isDefault: true } });
    }
  });
}

export async function setDefaultAddress(userId: string, addressId: string) {
  await prisma.$transaction(async (tx) => {
    const current = await tx.address.findFirst({ where: { id: addressId, userId } });
    if (!current) throw new AppError('ADDRESS_NOT_FOUND', 'Endereço não encontrado.', 404);
    await tx.address.updateMany({ where: { userId, isDefault: true }, data: { isDefault: false } });
    await tx.address.update({ where: { id: addressId }, data: { isDefault: true } });
  });
}
