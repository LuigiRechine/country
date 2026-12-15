import type { Metadata } from 'next';
import InfoPage from '@/components/info/InfoPage';

export const metadata: Metadata = { title: 'Cancelamentos' };

export default function Cancelamentos() {
  return (
    <InfoPage title="Cancelamentos">
      <p>O texto oficial desta política ainda está sendo preparado.</p>
      <p>Para dúvidas sobre cancelamentos, fale com a nossa equipe.</p>
    </InfoPage>
  );
}
