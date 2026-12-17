import type { Metadata } from 'next';
import InfoPage from '@/components/info/InfoPage';
import { COMMERCE } from '@/config/commerce';
import { formatBRL } from '@/lib/money';
import { productionTimeLabel } from '@/lib/pricing';

export const metadata: Metadata = { title: 'Política de Envios' };

export default function Envios() {
  const production = productionTimeLabel();
  return (
    <InfoPage title="Política de Envios">
      <p>Enviamos para todo o Brasil.</p>
      <p>O frete é grátis para compras a partir de {formatBRL(COMMERCE.freeShippingThresholdCents)}.</p>
      <p>Para compras abaixo desse valor, consulte o frete e o prazo de entrega com a nossa equipe.</p>
      {production && <p>{production}.</p>}
    </InfoPage>
  );
}
