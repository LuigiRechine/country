import { z } from 'zod';
import { email, optionalPhone, password, personName } from '@/lib/validation/common';

/** `undefined` = a tela não mostrou a opção (mantém a escolha atual). */
const whatsappOptIn = z.boolean().optional();
const phoneForWhatsApp = (v: { phone: string | null; whatsappOptIn?: boolean }) => !v.whatsappOptIn || v.phone !== null;
const PHONE_REQUIRED = { path: ['phone'], message: 'Informe o telefone com DDD para receber os avisos.' };

/** Lê a caixa de seleção do formulário. */
export const readWhatsAppOptIn = (raw: Record<string, string>) =>
  raw.whatsappChoice === '1' ? raw.whatsappOptIn === 'on' : undefined;

export const registerSchema = z
  .object({
    name: personName,
    email,
    phone: optionalPhone,
    whatsappOptIn,
    password,
    confirmPassword: z.string(),
  })
  .refine(phoneForWhatsApp, PHONE_REQUIRED)
  .refine((v) => v.password === v.confirmPassword, { path: ['confirmPassword'], message: 'As senhas não conferem.' });

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Informe a senha.').max(128),
});

export const profileSchema = z.object({ name: personName, phone: optionalPhone, whatsappOptIn }).refine(phoneForWhatsApp, PHONE_REQUIRED);

export const whatsappOptInSchema = z.object({ phone: optionalPhone }).refine((v) => v.phone !== null, PHONE_REQUIRED);

export const forgotPasswordSchema = z.object({ email });

export const resetPasswordSchema = z
  .object({ token: z.string().max(200), newPassword: password, confirmPassword: z.string() })
  .refine((v) => v.newPassword === v.confirmPassword, { path: ['confirmPassword'], message: 'As senhas não conferem.' });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Informe a senha atual.').max(128),
    newPassword: password,
    confirmPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, { path: ['confirmPassword'], message: 'As senhas não conferem.' });
