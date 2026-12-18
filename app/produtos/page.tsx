import type { Metadata } from 'next';
import { Suspense } from 'react';
import ProdutosClient from './ProdutosClient';

// Filtros na URL mostram recortes da mesma lista: o endereço principal é este.
export const metadata: Metadata = { title: 'Produtos', description: 'Botas, chapéus, camisas, calças, cintos e acessórios country.', alternates: { canonical: '/produtos' } };

export default function ProdutosPage() {
  return (
    <Suspense fallback={<div>Carregando...</div>}>
      <ProdutosClient />
    </Suspense>
  );
}