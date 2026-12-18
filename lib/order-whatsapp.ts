import { whatsappUrl } from '@/lib/whatsapp';

/**
 * Mensagem que o cliente envia à loja para combinar o pagamento de um pedido já registrado.
 * Com frete pendente, deixa claro que o valor final ainda será confirmado pela loja.
 */
export const orderWhatsappUrl = (code: string, totalLabel: string, shippingPending = false) =>
  whatsappUrl(
    shippingPending
      ? `Olá! Registrei o pedido ${code} no site (total parcial ${totalLabel}, sem frete). Gostaria de confirmar o valor do frete e combinar o pagamento.`
      : `Olá! Acabei de registrar o pedido ${code} no site (${totalLabel}) e gostaria de combinar o pagamento.`,
  );
