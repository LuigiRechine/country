import type { Metadata } from 'next';
import Link from 'next/link';
import InfoPage from '@/components/info/InfoPage';

export const metadata: Metadata = { title: 'Favoritos' };

export default function FavoritosPage() {
  return (
    <InfoPage title="Favoritos">
      <p>A lista de favoritos ainda não está disponível.</p>
      <p><Link href="/produtos" className="underline">Ver produtos</Link></p>
    </InfoPage>
  );
}
