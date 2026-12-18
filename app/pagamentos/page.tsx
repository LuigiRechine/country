import type { Metadata } from 'next';
import InfoPage from '@/components/info/InfoPage';
import { COMMERCE } from '@/config/commerce';

export const metadata: Metadata = { title: 'Pagamentos' };

export default function Pagamentos() {
  return (
    <InfoPage title="Pagamentos">
      <ul>
        <li>PIX, com {COMMERCE.pixDiscountPercent}% de desconto nos produtos.</li>
        <li>Cartão de crédito, em até {COMMERCE.maxCardInstallments}x.</li>
      </ul>
      <p>Não aceitamos boleto.</p>
      <p>O pagamento é feito na página do pedido, logo depois de registrá-lo. As condições de cada parcela aparecem na hora do pagamento.</p>
      <p>Quando o frete ainda precisa ser calculado, a loja combina o pagamento com você pelo WhatsApp.</p>
    </InfoPage>
  );
}
