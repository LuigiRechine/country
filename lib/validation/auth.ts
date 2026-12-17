import { z } from 'zod';
import { email, optionalPhone, password, personName } from '@/lib/validation/common';

export const registerSchema = z
  .object({
    name: personName,
    email,
    phone: optionalPhone,
    password,
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, { path: ['confirmPassword'], message: 'As senhas não conferem.' });

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Informe a senha.').max(128),
});

export const profileSchema = z.object({ name: personName, phone: optionalPhone });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Informe a senha atual.').max(128),
    newPassword: password,
    confirmPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, { path: ['confirmPassword'], message: 'As senhas não conferem.' });
