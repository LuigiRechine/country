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
      <p>Para saber as condições de parcelamento, fale com a nossa equipe.</p>
      <p>No momento, o pedido é enviado pelo WhatsApp e o pagamento é combinado com a loja.</p>
    </InfoPage>
  );
}
