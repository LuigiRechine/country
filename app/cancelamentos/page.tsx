import type { Metadata } from 'next';
import Link from 'next/link';
import InfoPage from '@/components/info/InfoPage';

export const metadata: Metadata = { title: 'Cancelamentos' };

export default function Cancelamentos() {
  return (
    <InfoPage title="Cancelamentos">
      <p>Para cancelar um pedido, fale com a nossa equipe pelo WhatsApp o quanto antes.</p>
      <p>
        Sobre a desistência de compras feitas pela internet, veja{' '}
        <Link href="/trocas-e-devolucoes" className="underline">Trocas e Devoluções</Link>.
      </p>
      <p>O texto oficial da política de cancelamento ainda está sendo preparado.</p>
    </InfoPage>
  );
}
