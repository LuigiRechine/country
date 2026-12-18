import { z } from 'zod';
import { COMMERCE, SHIPPING_SERVICES } from '@/config/commerce';
import { MAX_QUANTITY } from '@/lib/cart';

export const orderItemInput = z.object({
  productId: z.number().int().positive(),
  color: z.string().min(1).max(20),
  size: z.string().min(1).max(10),
  quantity: z.number().int().min(1).max(MAX_QUANTITY),
});

export const createOrderSchema = z.object({
  items: z.array(orderItemInput).min(1, 'O carrinho está vazio.').max(50),
  addressId: z.string().min(1),
  paymentMethod: z.enum(COMMERCE.paymentMethods.map((m) => (m === 'pix' ? 'PIX' : 'CREDIT_CARD')) as ['PIX', 'CREDIT_CARD']),
  installments: z.number().int().min(1).max(COMMERCE.maxCardInstallments).optional(),
  /** Modalidade de envio escolhida (o preço é sempre recalculado no servidor). */
  shippingServiceId: z.enum(SHIPPING_SERVICES.map((s) => s.id) as ['pac', 'sedex']).optional(),
  /** Gerado pelo navegador; repetir o mesmo valor devolve o mesmo pedido. */
  idempotencyKey: z.string().regex(/^[A-Za-z0-9_-]{16,64}$/, 'Chave de idempotência inválida.'),
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;

/** Prévia do checkout: o endereço é opcional (o frete por CEP só existe com endereço escolhido). */
export const quoteOrderSchema = z.object({
  items: createOrderSchema.shape.items,
  paymentMethod: createOrderSchema.shape.paymentMethod,
  installments: createOrderSchema.shape.installments,
  shippingServiceId: createOrderSchema.shape.shippingServiceId,
  addressId: z.string().min(1).optional(),
});
