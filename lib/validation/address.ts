import { z } from 'zod';
import { cep, optionalText, personName, text, uf } from '@/lib/validation/common';

export const addressSchema = z.object({
  label: optionalText(40),
  recipient: personName,
  cep,
  street: text('a rua', 2, 120),
  number: text('o número', 1, 20),
  complement: optionalText(60),
  district: text('o bairro', 2, 80),
  city: text('a cidade', 2, 80),
  state: uf,
  isDefault: z.boolean().default(false),
});

export type AddressInput = z.infer<typeof addressSchema>;
