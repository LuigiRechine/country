import type { PaymentMethod } from '@/config/commerce';
import type { CartItem } from '@/types/cart';
import { formatBRL, toCents } from '@/lib/money';
import { orderTotals } from '@/lib/pricing';
import { shippingLabel } from '@/lib/shipping';

export interface DeliveryData {
  nome: string;
  cep: string;
  rua: string;
  numero: string;
  bairro: string;
  cidade: string;
  estado: string;
}

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  pix: 'PIX',
  card: 'Cartão de crédito',
};

/** Texto enviado pelo cliente ao WhatsApp da loja. Não representa pedido confirmado. */
export function orderMessage(items: CartItem[], delivery: DeliveryData, method: PaymentMethod) {
  const subtotal = items.reduce((t, i) => t + toCents(i.preco) * i.quantidade, 0);
  const totals = orderTotals(subtotal, method);
  return [
    'Olá! Gostaria de fazer este pedido:',
    '',
    ...items.map((i) =>
      `• ${i.quantidade}x ${i.nome} (cód. ${String(i.productId).padStart(6, '0')}), tam. ${i.tamanho}, cor ${i.cor} - ${formatBRL(toCents(i.preco) * i.quantidade)}`,
    ),
    '',
    `Subtotal: ${formatBRL(subtotal)}`,
    ...(totals.discountCents ? [`Desconto PIX: -${formatBRL(totals.discountCents)}`] : []),
    `Frete: ${shippingLabel(totals.shipping)}`,
    `${totals.shipping.status === 'pending' ? 'Total sem frete' : 'Total'}: ${formatBRL(totals.totalCents)}`,
    `Pagamento: ${PAYMENT_LABELS[method]}`,
    '',
    `Entrega: ${delivery.nome}`,
    `${delivery.rua}, ${delivery.numero} - ${delivery.bairro}`,
    `${delivery.cidade}/${delivery.estado} - CEP ${delivery.cep}`,
  ].join('\n');
}
