import type { Metadata } from 'next';
import Link from 'next/link';
import InfoPage from '@/components/info/InfoPage';
import { COMMERCE } from '@/config/commerce';
import { POLICIES } from '@/config/policies';
import { STORE } from '@/config/store';
import { onlinePaymentEnabled } from '@/lib/payments';

export const metadata: Metadata = {
  title: 'Cancelamentos',
  description: 'Como cancelar um pedido antes ou depois do envio e como funciona o reembolso.',
};
// O texto depende de o pagamento online estar configurado no servidor.
export const dynamic = 'force-dynamic';

export default function Cancelamentos() {
  return (
    <InfoPage title="Cancelamentos" updatedAt={POLICIES.updatedAt}>
      <p>
        Para cancelar, fale com a gente pelo WhatsApp {STORE.whatsapp.display} ou pelo e-mail{' '}
        <a href={`mailto:${STORE.email}`} className="underline">{STORE.email}</a> e informe o número do pedido. Confirmamos o recebimento do seu pedido de cancelamento pelo mesmo canal.
      </p>

      <h2>Antes do pagamento</h2>
      <p>
        Você pode desistir sem custo nenhum.
        {onlinePaymentEnabled() && ` Pedidos com pagamento pelo site têm ${COMMERCE.paymentDeadlineHours} horas para serem pagos. Depois disso, são cancelados automaticamente e nada é cobrado.`}
      </p>

      <h2>Pago e ainda não enviado</h2>
      <p>Cancelamos o pedido e devolvemos tudo o que foi pago, inclusive o frete.</p>

      <h2>Já enviado</h2>
      <p>
        Avise a loja e, se preferir, recuse o pacote na entrega. Se já recebeu, você tem até {POLICIES.regretDays} dias corridos, contados do recebimento, para desistir da compra. Nos dois casos, devolvemos o valor dos produtos e o frete pago. Veja como enviar o produto em{' '}
        <Link href="/trocas-e-devolucoes" className="underline">Trocas e Devoluções</Link>.
      </p>

      <h2>Cancelamento pela loja</h2>
      <p>
        Se um produto pago não estiver disponível ou houver um problema que impeça a entrega, avisamos você. A escolha é sua: aceitar um produto equivalente, aguardar, quando for possível, ou cancelar e receber de volta tudo o que pagou.
      </p>

      <h2>Como o dinheiro volta</h2>
      <ul>
        <li><strong>PIX:</strong> em até {POLICIES.pixRefundBusinessDays} dias úteis depois do cancelamento ou, quando houver devolução, da chegada do produto à loja.</li>
        <li><strong>Cartão de crédito:</strong> pedimos o estorno logo depois do cancelamento ou da chegada do produto. A data em que ele aparece na fatura depende do banco emissor do cartão.</li>
      </ul>
      <p>O reembolso é feito pela mesma forma usada no pagamento. Se isso não for possível, combinamos outra com você.</p>
    </InfoPage>
  );
}
