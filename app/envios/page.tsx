import type { Metadata } from 'next';
import Link from 'next/link';
import InfoPage from '@/components/info/InfoPage';
import { COMMERCE, FREE_SHIPPING_REGIONS_LABEL } from '@/config/commerce';
import { POLICIES } from '@/config/policies';
import { STORE } from '@/config/store';
import { formatBRL } from '@/lib/money';
import { productionTimeLabel } from '@/lib/pricing';

export const metadata: Metadata = {
  title: 'Política de Envios',
  description: 'Modalidades, frete grátis, prazos e o que fazer se a entrega atrasar ou não chegar.',
};

export default function Envios() {
  const production = productionTimeLabel();
  return (
    <InfoPage title="Política de Envios" updatedAt={POLICIES.updatedAt}>
      <p>
        Enviamos para todo o Brasil pelos Correios, por PAC ou SEDEX. Os pedidos saem de {STORE.address.city}/{STORE.address.state}.
      </p>

      <h2>Frete grátis</h2>
      <p>
        O frete é grátis no PAC para compras a partir de {formatBRL(COMMERCE.freeShippingThresholdCents)} em produtos, com entrega nas regiões {FREE_SHIPPING_REGIONS_LABEL}. Vale a soma dos produtos, antes do desconto do PIX.
      </p>

      <h2>Frete calculado pelo CEP</h2>
      <p>
        Para as regiões Norte e Nordeste, ou abaixo desse valor, o frete e o prazo dos Correios são calculados na finalização da compra, pelo CEP de entrega. Você escolhe entre PAC e SEDEX e vê o valor antes de confirmar o pedido.
      </p>
      <p>Se o frete não puder ser calculado na hora, a nossa equipe informa o valor pelo WhatsApp antes do pagamento.</p>

      <h2>Prazo de entrega</h2>
      <ul>
        {production && <li>{production}.</li>}
        {POLICIES.dispatchBusinessDays !== null && (
          <li>Postamos o pedido em até {POLICIES.dispatchBusinessDays} dias úteis depois da confirmação do pagamento.</li>
        )}
        <li>O prazo mostrado na compra é o dos Correios e começa a contar na postagem, depois da confirmação do pagamento.</li>
        <li>Feriados, greves e eventos climáticos podem afetar a entrega. Se isso acontecer, ajudamos a acompanhar o pedido.</li>
      </ul>

      <h2>Na hora de receber</h2>
      <ul>
        <li>Confira o endereço antes de confirmar a compra, incluindo número e complemento. Se notar um erro, avise a loja antes do envio.</li>
        <li>Combine com alguém para receber o pacote. Quando não há ninguém, os Correios podem deixá-lo em uma agência para retirada, por tempo limitado.</li>
        <li>Se a embalagem chegar aberta ou danificada, registre com fotos e fale com a gente. Você também pode recusar o recebimento.</li>
      </ul>

      <h2>Se o pedido voltar para a loja</h2>
      <p>
        Quando a entrega não é concluída por endereço incorreto, ausência ou falta de retirada na agência, o pacote volta para nós. Entramos em contato para combinar um novo envio, e o novo frete pode ser cobrado. Se você não quiser mais o produto, veja{' '}
        <Link href="/cancelamentos" className="underline">Cancelamentos</Link>.
      </p>

      <h2>Atraso, extravio ou entrega não reconhecida</h2>
      <p>
        Passou do prazo, ou consta como entregue e você não recebeu? Fale com a gente. Nós cuidamos do contato com os Correios. Se a entrega não for cumprida, você pode escolher entre receber o produto, aceitar outro equivalente ou ter de volta tudo o que pagou, inclusive o frete, como prevê o art. 35 do{' '}
        <a href={STORE.links.cdc} target="_blank" rel="noopener noreferrer" className="underline">Código de Defesa do Consumidor</a>.
      </p>
    </InfoPage>
  );
}
