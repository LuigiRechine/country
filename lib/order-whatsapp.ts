import { whatsappUrl } from '@/lib/whatsapp';

/** Mensagem que o cliente envia à loja para combinar o pagamento de um pedido já registrado. */
export const orderWhatsappUrl = (code: string, totalLabel: string) =>
  whatsappUrl(`Olá! Acabei de registrar o pedido ${code} no site (${totalLabel}) e gostaria de combinar o pagamento.`);

