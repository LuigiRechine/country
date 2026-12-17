import type { Metadata } from 'next';
import InfoPage from '@/components/info/InfoPage';
import { STORE } from '@/config/store';

export const metadata: Metadata = { title: 'Garantia dos Produtos' };

export default function Garantia() {
  return (
    <InfoPage title="Garantia dos Produtos">
      <p>
        Os direitos do consumidor sobre vícios e defeitos dos produtos estão previstos no{' '}
        <a href={STORE.links.cdc} target="_blank" rel="noopener noreferrer" className="underline">
          Código de Defesa do Consumidor
        </a>.
      </p>
      <p>O texto oficial com os detalhes da garantia da loja ainda está sendo preparado.</p>
      <p>Para dúvidas sobre garantia, fale com a nossa equipe.</p>
    </InfoPage>
  );
}
