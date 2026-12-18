import type { Metadata } from 'next';
import Link from 'next/link';
import InfoPage from '@/components/info/InfoPage';
import { COMMERCE } from '@/config/commerce';
import { onlinePaymentEnabled } from '@/lib/payments';

export const metadata: Metadata = { title: 'Cancelamentos' };
// O texto depende de o pagamento online estar configurado no servidor.
export const dynamic = 'force-dynamic';

export default function Cancelamentos() {
  return (
    <InfoPage title="Cancelamentos">
      <p>Para cancelar um pedido, fale com a nossa equipe pelo WhatsApp o quanto antes.</p>
      {onlinePaymentEnabled() && (
        <p>Pedidos com pagamento pelo site têm {COMMERCE.paymentDeadlineHours} horas para serem pagos. Depois disso, são cancelados automaticamente e nada é cobrado.</p>
      )}
      <p>
        Sobre a desistência de compras feitas pela internet, veja{' '}
        <Link href="/trocas-e-devolucoes" className="underline">Trocas e Devoluções</Link>.
      </p>
      <p>O texto oficial da política de cancelamento ainda está sendo preparado.</p>
    </InfoPage>
  );
}
