import type { Metadata } from 'next';
import InfoPage from '@/components/info/InfoPage';
import { COMMERCE, FREE_SHIPPING_REGIONS_LABEL } from '@/config/commerce';
import { formatBRL } from '@/lib/money';
import { productionTimeLabel } from '@/lib/pricing';

export const metadata: Metadata = { title: 'Política de Envios' };

export default function Envios() {
  const production = productionTimeLabel();
  return (
    <InfoPage title="Política de Envios">
      <p>Enviamos para todo o Brasil.</p>
      <p>Enviamos pelos Correios, por PAC ou SEDEX.</p>
      <p>O frete é grátis no PAC para compras a partir de {formatBRL(COMMERCE.freeShippingThresholdCents)} em produtos com entrega nas regiões {FREE_SHIPPING_REGIONS_LABEL}.</p>
      <p>Para as regiões Norte e Nordeste, ou abaixo desse valor, o frete e o prazo dos Correios são calculados no checkout, pelo CEP de entrega, e você escolhe entre PAC e SEDEX.</p>
      {production && <p>{production}.</p>}
    </InfoPage>
  );
}
