import type { Metadata } from 'next';
import Link from 'next/link';
import InfoPage from '@/components/info/InfoPage';
import { POLICIES } from '@/config/policies';
import { STORE } from '@/config/store';

export const metadata: Metadata = {
  title: 'Garantia dos Produtos',
  description: 'Prazo da garantia legal, o que ela cobre, como pedir e quais são as soluções.',
};

export default function Garantia() {
  return (
    <InfoPage title="Garantia dos Produtos" updatedAt={POLICIES.updatedAt}>
      <p>
        Todo produto vendido pela {STORE.name} tem a garantia prevista no{' '}
        <a href={STORE.links.cdc} target="_blank" rel="noopener noreferrer" className="underline">
          Código de Defesa do Consumidor
        </a>, sem custo para você.
      </p>

      <h2>Prazo</h2>
      <ul>
        <li><strong>{POLICIES.legalWarrantyDays} dias a partir do recebimento</strong> para produtos duráveis, como botas, chapéus, cintos, fivelas e roupas.</li>
        <li>Se o defeito não era visível na entrega e só aparece com o uso, esse prazo começa no dia em que ele é percebido.</li>
        <li>Se a marca oferecer garantia própria, ela se soma à garantia legal e segue as condições do fabricante.</li>
      </ul>

      <h2>O que a garantia cobre</h2>
      <p>Defeitos de fabricação, como descolamento de sola, costura que se solta, peça metálica que quebra em uso normal ou falha no material.</p>

      <h2>O que a garantia não cobre</h2>
      <ul>
        <li>Desgaste natural do uso, como a sola gasta ou as marcas de dobra no couro.</li>
        <li>Danos por acidente, mau uso ou falta de cuidado, como exposição a produtos químicos, calor forte ou lavagem contrária à etiqueta.</li>
        <li>Alterações ou consertos feitos por terceiros, quando forem a causa do problema.</li>
      </ul>
      <p>Variações de tom, textura e marcas naturais fazem parte do couro e de outros materiais naturais.</p>

      <h2>Como pedir</h2>
      <ul>
        <li>Fale com a gente pelo WhatsApp {STORE.whatsapp.display} ou pelo e-mail <a href={`mailto:${STORE.email}`} className="underline">{STORE.email}</a>.</li>
        <li>Informe o número do pedido, descreva o defeito e envie fotos.</li>
        <li>Se for preciso analisar o produto, orientamos o envio, sem custo para você.</li>
      </ul>

      <h2>Como resolvemos</h2>
      <p>O defeito deve ser resolvido em até {POLICIES.repairMaxDays} dias. Se isso não acontecer, a escolha é sua:</p>
      <ul>
        <li>outro produto igual, em perfeitas condições;</li>
        <li>o dinheiro de volta, com o valor atualizado; ou</li>
        <li>um abatimento proporcional no preço.</li>
      </ul>
      <p>Quando o conserto comprometer a qualidade ou diminuir o valor do produto, você pode escolher uma dessas opções de imediato.</p>
      <p>Se a análise não encontrar defeito de fabricação, explicamos o motivo por escrito.</p>

      <p>
        O produto chegou errado ou você só quer trocar o tamanho? Veja{' '}
        <Link href="/trocas-e-devolucoes" className="underline">Trocas e Devoluções</Link>.
      </p>
    </InfoPage>
  );
}
