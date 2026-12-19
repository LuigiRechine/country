import type { Metadata } from 'next';
import Link from 'next/link';
import InfoPage from '@/components/info/InfoPage';
import { COMMERCE } from '@/config/commerce';
import { POLICIES } from '@/config/policies';
import { onlinePaymentEnabled } from '@/lib/payments';

export const metadata: Metadata = {
  title: 'Pagamentos',
  description: 'Formas de pagamento aceitas, desconto no PIX, parcelamento no cartão e prazo para pagar.',
};
// O texto depende de o pagamento online estar configurado no servidor (variáveis de ambiente).
export const dynamic = 'force-dynamic';

export default function Pagamentos() {
  const online = onlinePaymentEnabled();
  return (
    <InfoPage title="Pagamentos" updatedAt={POLICIES.updatedAt}>
      <p>Aceitamos PIX e cartão de crédito. Não aceitamos boleto.</p>

      <h2>PIX</h2>
      <ul>
        <li>{COMMERCE.pixDiscountPercent}% de desconto nos produtos. O desconto não se aplica ao frete.</li>
        {online && <li>O código aparece na página do pedido, para copiar ou ler com o aplicativo do seu banco.</li>}
        {online && <li>A confirmação costuma chegar em poucos instantes, e a página do pedido é atualizada.</li>}
      </ul>

      <h2>Cartão de crédito</h2>
      <ul>
        <li>Parcelamento em até {COMMERCE.maxCardInstallments}x.</li>
        {online ? (
          <>
            <li>O número de parcelas, o valor de cada uma e o total aparecem antes de você confirmar o pagamento.</li>
            <li>O pagamento pode passar por uma análise de segurança. Nesse caso, o pedido fica em análise até a resposta.</li>
            <li>Se o cartão for recusado, você pode tentar de novo, usar outro cartão ou pagar com PIX, dentro do prazo do pedido.</li>
          </>
        ) : (
          <li>Para saber as condições de parcelamento, fale com a nossa equipe.</li>
        )}
      </ul>

      <h2>Como e quando pagar</h2>
      {online ? (
        <>
          <p>O pagamento é feito na página do pedido, logo depois de registrá-lo.</p>
          <p>O prazo para pagar é de {COMMERCE.paymentDeadlineHours} horas. Sem o pagamento, o pedido é cancelado automaticamente.</p>
          <p>Quando o frete ainda precisa ser calculado, a loja combina o pagamento com você pelo WhatsApp.</p>
        </>
      ) : (
        <p>No momento, o pedido é enviado pelo WhatsApp e o pagamento é combinado com a loja.</p>
      )}

      <h2>Segurança</h2>
      <ul>
        <li>Não guardamos o número completo nem o código de segurança do seu cartão.{online && ' Esses dados são tratados pela empresa que processa o pagamento.'}</li>
        <li>Nunca pedimos senha de banco ou código de segurança do cartão por mensagem ou telefone.</li>
        <li>Na dúvida sobre uma cobrança, confirme com a loja pelos contatos deste site antes de pagar.</li>
      </ul>

      <h2>Reembolsos</h2>
      <p>
        Os prazos para receber o dinheiro de volta estão em{' '}
        <Link href="/cancelamentos" className="underline">Cancelamentos</Link>.
      </p>
    </InfoPage>
  );
}
