import type { Metadata } from 'next';
import Link from 'next/link';
import InfoPage from '@/components/info/InfoPage';

export const metadata: Metadata = { title: 'Página não encontrada' };

export default function NotFound() {
  return (
    <InfoPage title="Página não encontrada">
      <p>O produto ou a página que você procura não existe.</p>
      <p><Link href="/produtos" className="underline">Ver todos os produtos</Link></p>
    </InfoPage>
  );
}
