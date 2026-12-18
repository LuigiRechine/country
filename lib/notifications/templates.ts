import { STORE, addressLines } from '@/config/store';
import { formatDateTime } from '@/lib/format';
import { formatBRL } from '@/lib/money';
import { PAYMENT_METHOD_LABEL } from '@/lib/order-status';
import { absoluteUrl } from '@/lib/site';
import type { Order, OrderItem } from '@/generated/prisma/client';

/** Avisos ao cliente. STORE_* vão para a caixa da loja. */
export type OrderNoticeEvent = 'ORDER_RECEIVED' | 'PAYMENT_APPROVED' | 'ORDER_EXPIRED' | 'ORDER_CANCELLED' | 'ORDER_SHIPPED' | 'STORE_ORDER_PAID';

export type NoticeOrder = Order & { items: OrderItem[] };

export interface EmailContent { subject: string; html: string; text: string }

export const escapeHtml = (v: string) =>
  v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const firstName = (name: string) => name.trim().split(/\s+/)[0] || 'cliente';
const oneLine = (v: string) => v.replace(/[\r\n]+/g, ' ').trim();

interface Layout { title: string; paragraphs: string[]; order?: NoticeOrder; button?: { label: string; url: string }; note?: string }

const shippingLabel = (o: Order) => {
  const value = o.shippingStatus === 'FREE' ? 'Grátis' : o.shippingStatus === 'PAID' ? formatBRL(o.shippingCents ?? 0) : 'A calcular';
  return o.shippingService && o.shippingStatus !== 'PENDING_QUOTE' ? `${value} (${o.shippingService})` : value;
};

/** E-mail em HTML simples (tabelas e estilos embutidos, por causa dos leitores de e-mail) + texto puro. */
function render(subject: string, { title, paragraphs, order, button, note }: Layout): EmailContent {
  const e = escapeHtml;
  const rows: [string, string][] = order
    ? [
        ['Subtotal', formatBRL(order.subtotalCents)],
        ...(order.discountCents > 0 ? [['Desconto PIX', `-${formatBRL(order.discountCents)}`] as [string, string]] : []),
        ['Frete', shippingLabel(order)],
        [order.shippingStatus === 'PENDING_QUOTE' ? 'Total parcial (sem frete)' : 'Total', formatBRL(order.totalCents)],
      ]
    : [];
  const items = order?.items ?? [];
  const footer = `${STORE.legal.name} · CNPJ ${STORE.legal.cnpj}`;
  const cell = 'padding:8px 0;border-bottom:1px solid #e8dcc8;font-size:14px;';
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${e(subject)}</title></head>
<body style="margin:0;background:#f5efe6;font-family:Arial,Helvetica,sans-serif;color:#3b2a1a;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:8px;">
<tr><td style="background:#3b1f0a;color:#ffffff;padding:20px 24px;border-radius:8px 8px 0 0;font-family:Georgia,serif;font-size:20px;">${e(STORE.name)}</td></tr>
<tr><td style="padding:24px;">
<h1 style="margin:0 0 16px;font-family:Georgia,serif;font-size:22px;">${e(title)}</h1>
${paragraphs.map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.5;">${e(p)}</p>`).join('\n')}
${button ? `<p style="margin:20px 0;"><a href="${e(button.url)}" style="display:inline-block;background:#8b4513;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:6px;font-weight:bold;font-size:15px;">${e(button.label)}</a></p>` : ''}
${items.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:12px;">${items.map((i) => `<tr><td style="${cell}">${e(i.productName)}<br><span style="color:#6b5a48;">Tam. ${e(i.size)} · ${i.quantity}x ${e(formatBRL(i.unitPriceCents))}</span></td><td align="right" style="${cell}">${e(formatBRL(i.totalCents))}</td></tr>`).join('')}${rows.map(([k, v]) => `<tr><td style="${cell}">${e(k)}</td><td align="right" style="${cell}"><strong>${e(v)}</strong></td></tr>`).join('')}</table>` : ''}
${note ? `<p style="margin:18px 0 0;font-size:13px;color:#6b5a48;line-height:1.5;">${e(note)}</p>` : ''}
</td></tr>
<tr><td style="padding:16px 24px;border-top:1px solid #e8dcc8;font-size:12px;color:#6b5a48;line-height:1.5;">Dúvidas? WhatsApp ${e(STORE.whatsapp.display)} ou ${e(STORE.email)}.<br>${e(footer)}<br>${addressLines().map(e).join(' – ')}</td></tr>
</table></td></tr></table></body></html>`;
  const text = [
    title, '', ...paragraphs.flatMap((p) => [p, '']),
    ...(button ? [`${button.label}: ${button.url}`, ''] : []),
    ...items.map((i) => `- ${i.quantity}x ${i.productName} (Tam. ${i.size}): ${formatBRL(i.totalCents)}`),
    ...rows.map(([k, v]) => `${k}: ${v}`),
    ...(note ? ['', note] : []),
    '', `Dúvidas? WhatsApp ${STORE.whatsapp.display} ou ${STORE.email}.`, footer,
  ].join('\n');
  return { subject: oneLine(subject), html, text };
}

const orderUrl = (o: Order) => absoluteUrl(`/pedidos/${o.code}`);

export function orderEmail(event: OrderNoticeEvent, order: NoticeOrder): EmailContent {
  const hello = `Olá, ${firstName(order.customerName)}!`;
  const button = { label: 'Ver meu pedido', url: orderUrl(order) };
  switch (event) {
    case 'ORDER_RECEIVED': {
      const how = order.paymentDueAt
        ? `Para garantir a compra, pague pela página do pedido até ${formatDateTime(order.paymentDueAt)}. Depois desse horário, o pedido é cancelado automaticamente.`
        : order.shippingStatus === 'PENDING_QUOTE'
          ? 'O frete ainda será calculado pela nossa equipe, que vai combinar o valor final e o pagamento com você pelo WhatsApp.'
          : 'Combine o pagamento com a nossa equipe pelo WhatsApp, informando o código do pedido.';
      return render(`Recebemos o seu pedido ${order.code}`, {
        title: 'Recebemos o seu pedido', order,
        button: order.paymentDueAt ? { label: 'Pagar meu pedido', url: orderUrl(order) } : button,
        paragraphs: [`${hello} O pedido ${order.code} foi registrado e ainda não está pago.`, how, `Forma de pagamento escolhida: ${PAYMENT_METHOD_LABEL[order.paymentMethod]}.`],
      });
    }
    case 'PAYMENT_APPROVED':
      return render(`Pagamento aprovado: pedido ${order.code}`, {
        title: 'Pagamento aprovado', order, button,
        paragraphs: [`${hello} O pagamento do pedido ${order.code} foi aprovado. Obrigado pela compra!`, 'Agora a nossa equipe vai conferir e preparar o seu pedido. Você acompanha cada etapa pela página do pedido.'],
      });
    case 'ORDER_EXPIRED':
      return render(`Pedido ${order.code} cancelado por falta de pagamento`, {
        title: 'O prazo de pagamento terminou', button: { label: 'Voltar à loja', url: absoluteUrl('/produtos') },
        paragraphs: [`${hello} Não identificamos o pagamento do pedido ${order.code} dentro do prazo, e por isso ele foi cancelado.`, 'Se ainda quiser os produtos, é só fazer um novo pedido.'],
        note: 'Se você já tinha pago, responda a este e-mail ou fale conosco pelo WhatsApp com o código do pedido.',
      });
    case 'ORDER_CANCELLED':
      return render(`Pedido ${order.code} cancelado`, {
        title: 'Seu pedido foi cancelado', button,
        paragraphs: [
          `${hello} O pedido ${order.code} foi cancelado.`,
          ...(order.cancelReason ? [`Motivo: ${oneLine(order.cancelReason)}`] : []),
          ...(order.paymentStatus === 'APPROVED' ? ['Como o pagamento já tinha sido aprovado, a nossa equipe vai tratar da devolução do valor com você.'] : []),
        ],
      });
    case 'ORDER_SHIPPED':
      return render(`Pedido ${order.code} enviado`, {
        title: 'Seu pedido foi enviado', button,
        paragraphs: [`${hello} O pedido ${order.code} já saiu da loja.`, ...(order.shippingService && order.shippingDaysMax ? [`Envio por ${order.shippingService}, com prazo dos Correios de até ${order.shippingDaysMax} ${order.shippingDaysMax === 1 ? 'dia' : 'dias'} após a postagem.`] : [])],
      });
    case 'STORE_ORDER_PAID':
      return render(`Venda paga: ${order.code} (${formatBRL(order.totalCents)})`, {
        title: 'Nova venda paga no site', order,
        button: { label: 'Abrir no painel', url: absoluteUrl(`/painel/pedidos/${order.code}`) },
        paragraphs: [`O pedido ${order.code} foi pago e está esperando a validação no painel.`],
      });
  }
}

/** Modelos do WhatsApp. Os textos EXATOS para cadastrar na Meta estão em docs/avisos.md. */
export function orderWhatsApp(event: OrderNoticeEvent, order: Order): { template: string; params: string[] } | null {
  const base = [firstName(order.customerName).slice(0, 60), order.code];
  switch (event) {
    case 'ORDER_RECEIVED': return { template: 'pedido_recebido', params: [...base, formatBRL(order.totalCents)] };
    case 'PAYMENT_APPROVED': return { template: 'pagamento_aprovado', params: [...base, formatBRL(order.totalCents)] };
    case 'ORDER_EXPIRED': return { template: 'pedido_expirado', params: base };
    case 'ORDER_CANCELLED': return { template: 'pedido_cancelado', params: base };
    case 'ORDER_SHIPPED': return { template: 'pedido_enviado', params: base };
    case 'STORE_ORDER_PAID': return null;
  }
}

export function passwordResetEmail(name: string, url: string, minutes: number): EmailContent {
  return render(`Redefinir a sua senha na ${STORE.name}`, {
    title: 'Redefinir a senha', button: { label: 'Criar nova senha', url },
    paragraphs: [`Olá, ${firstName(name)}! Recebemos um pedido para trocar a senha da sua conta.`, `O link abaixo vale por ${minutes} minutos e só pode ser usado uma vez.`],
    note: 'Se não foi você, ignore este e-mail: a sua senha continua a mesma.',
  });
}

export function passwordChangedEmail(name: string): EmailContent {
  return render(`A sua senha foi alterada na ${STORE.name}`, {
    title: 'Senha alterada', button: { label: 'Entrar na minha conta', url: absoluteUrl('/login') },
    paragraphs: [`Olá, ${firstName(name)}! A senha da sua conta acabou de ser alterada e os outros aparelhos foram desconectados.`],
    note: 'Se não foi você, redefina a senha agora mesmo e fale conosco.',
  });
}
