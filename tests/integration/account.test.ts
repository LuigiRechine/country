import './env';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { hasTestDb } from './env';
import { prisma } from '@/lib/db/client';
import { addressSchema } from '@/lib/validation/address';
import { profileSchema } from '@/lib/validation/auth';
import {
  MAX_ADDRESSES, createAddress, deleteAddress, listAddresses, setDefaultAddress, updateAddress, updateProfile,
} from '@/lib/services/account-service';
import { ADDRESS, createTestUser, resetEverythingAndSeed, resetTransactional } from './helpers';

const input = (over: Record<string, unknown> = {}) =>
  addressSchema.parse({ ...ADDRESS, label: 'Casa', cep: '18200-170', state: 'sp', ...over, complement: undefined });

describe.skipIf(!hasTestDb)('dados do cliente e endereços', () => {
  beforeAll(resetEverythingAndSeed);
  beforeEach(resetTransactional);
  afterAll(() => prisma.$disconnect());

  it('atualiza nome e telefone', async () => {
    const user = await createTestUser();
    const data = profileSchema.parse({ name: '  Maria   da  Silva ', phone: '(15) 3527-7550' });
    const updated = await updateProfile(user.id, data);
    expect(updated).toMatchObject({ name: 'Maria da Silva', phone: '1535277550', email: user.email });
    expect(profileSchema.parse({ name: 'Maria', phone: '' }).phone).toBeNull();
  });

  it('normaliza o endereço (CEP só com números, UF em maiúsculas)', () => {
    const a = input();
    expect(a.cep).toBe('18200170');
    expect(a.state).toBe('SP');
    expect(addressSchema.safeParse({ ...ADDRESS, cep: '123' }).success).toBe(false);
    expect(addressSchema.safeParse({ ...ADDRESS, state: 'SAO' }).success).toBe(false);
  });

  it('o primeiro endereço vira o padrão e só existe um padrão por vez', async () => {
    const user = await createTestUser();
    const first = await createAddress(user.id, input());
    const second = await createAddress(user.id, input({ label: 'Trabalho', number: '200' }));
    expect(first.isDefault).toBe(true);
    expect(second.isDefault).toBe(false);

    const third = await createAddress(user.id, input({ label: 'Sítio', number: '300', isDefault: true }));
    const list = await listAddresses(user.id);
    expect(list.filter((a) => a.isDefault).map((a) => a.id)).toEqual([third.id]);

    await setDefaultAddress(user.id, second.id);
    expect((await listAddresses(user.id)).filter((a) => a.isDefault).map((a) => a.id)).toEqual([second.id]);
  });

  it('edita e exclui; excluir o padrão promove outro endereço', async () => {
    const user = await createTestUser();
    const a = await createAddress(user.id, input());
    const b = await createAddress(user.id, input({ label: 'Trabalho', number: '200' }));

    const edited = await updateAddress(user.id, b.id, input({ label: 'Escritório', number: '500' }));
    expect(edited).toMatchObject({ label: 'Escritório', number: '500' });

    await deleteAddress(user.id, a.id);
    const remaining = await listAddresses(user.id);
    expect(remaining).toHaveLength(1);
    expect(remaining[0]).toMatchObject({ id: b.id, isDefault: true });
  });

  it('um cliente não enxerga nem altera endereços de outro', async () => {
    const owner = await createTestUser('dono@example.com');
    const intruder = await createTestUser('intruso@example.com');
    const address = await createAddress(owner.id, input());

    await expect(updateAddress(intruder.id, address.id, input({ street: 'Invadida' }))).rejects.toMatchObject({ code: 'ADDRESS_NOT_FOUND' });
    await expect(deleteAddress(intruder.id, address.id)).rejects.toMatchObject({ code: 'ADDRESS_NOT_FOUND' });
    await expect(setDefaultAddress(intruder.id, address.id)).rejects.toMatchObject({ code: 'ADDRESS_NOT_FOUND' });
    expect(await listAddresses(intruder.id)).toHaveLength(0);
    expect((await prisma.address.findUniqueOrThrow({ where: { id: address.id } })).street).toBe('Rua Barbosa Franco');
  });

  it(`limita a ${MAX_ADDRESSES} endereços por cliente`, async () => {
    const user = await createTestUser();
    for (let i = 0; i < MAX_ADDRESSES; i++) await createAddress(user.id, input({ number: String(i + 1) }));
    await expect(createAddress(user.id, input())).rejects.toMatchObject({ code: 'ADDRESS_LIMIT' });
  });

  it('apagar o usuário apaga seus endereços e sessões', async () => {
    const user = await createTestUser();
    await createAddress(user.id, input());
    await prisma.user.delete({ where: { id: user.id } });
    expect(await prisma.address.count()).toBe(0);
  });
});
