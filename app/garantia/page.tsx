import type { Metadata } from 'next';
import InfoPage from '@/components/info/InfoPage';

export const metadata: Metadata = { title: 'Garantia dos Produtos' };

export default function Garantia() {
  return (
    <InfoPage title="Garantia dos Produtos">
      <p>O texto oficial desta política ainda está sendo preparado.</p>
      <p>Para dúvidas sobre garantia, fale com a nossa equipe.</p>
    </InfoPage>
  );
}
