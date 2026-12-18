'use server';

import { revalidatePath } from 'next/cache';
import { isAppError } from '@/lib/errors';
import { formToObject, type FormState } from '@/lib/forms';
import { fieldErrors } from '@/lib/validation/common';
import { changePasswordSchema, profileSchema, readWhatsAppOptIn, whatsappOptInSchema } from '@/lib/validation/auth';
import { addressSchema } from '@/lib/validation/address';
import { requireUser } from '@/lib/auth/dal';
import { readSessionToken } from '@/lib/auth/cookies';
import { changePassword } from '@/lib/services/auth-service';
import {
  createAddress, deleteAddress, setDefaultAddress, updateAddress, updateProfile,
} from '@/lib/services/account-service';

const done = (message: string): FormState => ({ ok: true, message });

export async function updateProfileAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const raw = formToObject(formData);
  const parsed = profileSchema.safeParse({ ...raw, whatsappOptIn: readWhatsAppOptIn(raw) });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values: raw };
  await updateProfile(user.id, parsed.data);
  revalidatePath('/minha-conta');
  return done('Dados atualizados.');
}

/** Ativa os avisos por WhatsApp (convite do checkout). */
export async function saveWhatsAppOptInAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser('/checkout');
  const raw = formToObject(formData);
  const parsed = whatsappOptInSchema.safeParse(raw);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values: { phone: raw.phone ?? '' } };
  await updateProfile(user.id, { phone: parsed.data.phone, whatsappOptIn: true });
  return done('Pronto! Os avisos dos seus pedidos vão chegar neste WhatsApp.');
}

export async function changePasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = changePasswordSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  try {
    await changePassword(user.id, parsed.data, (await readSessionToken()) ?? undefined);
  } catch (error) {
    if (isAppError(error)) return { error: error.message, fieldErrors: error.details as Record<string, string> | undefined };
    throw error;
  }
  return done('Senha alterada. Os outros aparelhos foram desconectados.');
}

/** Cria (sem `id`) ou edita (com `id`) um endereço do usuário logado. */
export async function saveAddressAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const raw = formToObject(formData);
  const parsed = addressSchema.safeParse({ ...raw, isDefault: raw.isDefault === 'on' || raw.isDefault === 'true' });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values: raw };
  let saved;
  try {
    saved = raw.id ? await updateAddress(user.id, raw.id, parsed.data) : await createAddress(user.id, parsed.data);
  } catch (error) {
    if (isAppError(error)) return { error: error.message, values: raw };
    throw error;
  }
  revalidatePath('/minha-conta');
  revalidatePath('/checkout');
  return { ...done('Endereço salvo.'), data: { addressId: saved.id } };
}

export async function deleteAddressAction(addressId: string) {
  const user = await requireUser();
  try { await deleteAddress(user.id, addressId); } catch (error) { if (!isAppError(error)) throw error; }
  revalidatePath('/minha-conta');
  revalidatePath('/checkout');
}

export async function setDefaultAddressAction(addressId: string) {
  const user = await requireUser();
  try { await setDefaultAddress(user.id, addressId); } catch (error) { if (!isAppError(error)) throw error; }
  revalidatePath('/minha-conta');
  revalidatePath('/checkout');
}
