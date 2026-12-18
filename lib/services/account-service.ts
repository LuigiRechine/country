import { prisma } from '@/lib/db/client';
import { AppError } from '@/lib/errors';
import type { AddressInput } from '@/lib/validation/address';

export const MAX_ADDRESSES = 10;

export async function updateProfile(userId: string, { whatsappOptIn, ...data }: { name?: string; phone: string | null; whatsappOptIn?: boolean }) {
  const current = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { whatsappOptIn: true } });
  // Sem telefone não há autorização; sem a opção na tela, vale a escolha atual.
  const optIn = data.phone !== null && (whatsappOptIn ?? current.whatsappOptIn);
  return prisma.user.update({
    where: { id: userId },
    data: { ...data, whatsappOptIn: optIn, ...(optIn === current.whatsappOptIn ? {} : { whatsappOptInAt: optIn ? new Date() : null }) },
    select: { id: true, name: true, email: true, phone: true },
  });
}

export const listAddresses = (userId: string) =>
  prisma.address.findMany({ where: { userId }, orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }] });

const norm = (v: string | null | undefined) =>
  (v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Dois endereços são equivalentes se tudo, exceto a identificação (label), for igual. */
export const sameAddress = (a: AddressInput, b: AddressInput) =>
  a.cep === b.cep && a.state === b.state &&
  [['street'], ['number'], ['complement'], ['district'], ['city'], ['recipient']].every(([k]) =>
    norm(a[k as keyof AddressInput] as string | null) === norm(b[k as keyof AddressInput] as string | null));

/**
 * Cria um endereço, evitando duplicatas: se o cliente já tem um idêntico (mesmo CEP, rua,
 * número, complemento, bairro, cidade, UF e destinatário), devolve o existente.
 */
export async function createAddress(userId: string, input: AddressInput) {
  return prisma.$transaction(async (tx) => {
    const all = await tx.address.findMany({ where: { userId } });
    const equivalent = all.find((a) => sameAddress(a as unknown as AddressInput, input));
    if (equivalent) {
      if (input.isDefault && !equivalent.isDefault) {
        await tx.address.updateMany({ where: { userId, isDefault: true }, data: { isDefault: false } });
        return tx.address.update({ where: { id: equivalent.id }, data: { isDefault: true } });
      }
      return equivalent;
    }
    const count = all.length;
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
