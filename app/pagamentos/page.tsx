import type { Metadata } from 'next';
import InfoPage from '@/components/info/InfoPage';
import { COMMERCE } from '@/config/commerce';
import { onlinePaymentEnabled } from '@/lib/payments';

export const metadata: Metadata = { title: 'Pagamentos' };
// O texto depende de o pagamento online estar configurado no servidor (variáveis de ambiente).
export const dynamic = 'force-dynamic';

export default function Pagamentos() {
  const online = onlinePaymentEnabled();
  return (
    <InfoPage title="Pagamentos">
      <ul>
        <li>PIX, com {COMMERCE.pixDiscountPercent}% de desconto nos produtos.</li>
        <li>Cartão de crédito, em até {COMMERCE.maxCardInstallments}x.</li>
      </ul>
      <p>Não aceitamos boleto.</p>
      {online ? (
        <>
          <p>O pagamento é feito na página do pedido, logo depois de registrá-lo. As condições de cada parcela aparecem na hora do pagamento.</p>
          <p>O prazo para pagar é de {COMMERCE.paymentDeadlineHours} horas. Sem o pagamento, o pedido é cancelado automaticamente.</p>
          <p>Quando o frete ainda precisa ser calculado, a loja combina o pagamento com você pelo WhatsApp.</p>
        </>
      ) : (
        <>
          <p>Para saber as condições de parcelamento, fale com a nossa equipe.</p>
          <p>No momento, o pedido é enviado pelo WhatsApp e o pagamento é combinado com a loja.</p>
        </>
      )}
    </InfoPage>
  );
}
