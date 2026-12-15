'use client';

// app/produtos/page.tsx

import { useState, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import WhatsAppButton from '@/components/layout/WhatsAppButton';
import Breadcrumb from '@/components/products/Breadcrumb';
import FilterSidebar from '@/components/products/FilterSidebar';
import SortBar from '@/components/products/SortBar';
import ProductGrid from '@/components/products/ProductGrid';
import Pagination from '@/components/products/Pagination';
import { products as allProducts } from '@/data/products';
import { filterProducts, sortProducts } from '@/lib/catalog';
import type { ProductFilters, SortOption } from '@/types/filters';
import '@/styles/productsPage.css';

const PRODUCTS_PER_PAGE = 8;

const INITIAL_FILTERS: ProductFilters = {
  categorias: [],
  generos: [],

  marcas: [],

  precoMin: 0,
  precoMax: 2000,

  cores: [],
  tamanhos: [],
};


export default function ProdutosClient() {
  // A chave reinicia filtros, ordenação e página quando a navegação muda a URL.
  const searchParams = useSearchParams();
  return <Catalogo key={searchParams.toString()} />;
}

function Catalogo() {
  const searchParams = useSearchParams();
  const generoParam = searchParams.get('genero');
  const categoriaParam = searchParams.get('categoria');
  const marcaParam = searchParams.get('marca');
  const buscaParam = searchParams.get('busca');
  const destaqueParam = searchParams.get('destaque');

  const [filters, setFilters] = useState<ProductFilters>(INITIAL_FILTERS);
  const [sort, setSort] = useState<SortOption>('mais-vendidos');
  const [page, setPage] = useState(1);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const router = useRouter();

  // ── Filtragem ──────────────────────────────────────────────────────────────
  const filtered = useMemo(
    () => filterProducts(allProducts, filters, {
      genero: generoParam,
      categoria: categoriaParam,
      marca: marcaParam,
      busca: buscaParam,
      destaque: destaqueParam,
    }),
    [filters, generoParam, categoriaParam, marcaParam, buscaParam, destaqueParam],
  );

  // ── Título dinâmico baseado na URL ─────────────────────────────────────────
  const pageTitle = useMemo(() => {
    if (buscaParam) return `Busca: ${buscaParam}`;
    if (destaqueParam === 'mais-vendidos') return 'Mais Vendidos';
    if (generoParam && categoriaParam) return `${categoriaParam} ${generoParam}`;
    if (generoParam) return `Produtos ${generoParam}`;
    if (categoriaParam) return categoriaParam;
    return 'Todos os Produtos';
  }, [buscaParam, destaqueParam, generoParam, categoriaParam]);

  // ── Ordenação ──────────────────────────────────────────────────────────────
  const sorted = useMemo(() => sortProducts(filtered, sort), [filtered, sort]);

  // ── Paginação ──────────────────────────────────────────────────────────────
  const totalPages = Math.max(1, Math.ceil(sorted.length / PRODUCTS_PER_PAGE));
  const paginated = sorted.slice((page - 1) * PRODUCTS_PER_PAGE, page * PRODUCTS_PER_PAGE);

  function handlePageChange(p: number) {
    setPage(p);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleFiltersChange(next: ProductFilters) {
    setFilters(next);
    setPage(1);
  }

  return (
    <>
      <Navbar />

      <main className="products-page">
        <div className="products-page-container">

          <Breadcrumb
            items={[
              { label: 'Home', href: '/' },
              { label: 'Produtos' },
            ]}
          />

          <header className="products-page-header">
            <h1 className="products-page-title">{pageTitle}</h1>  {/* ← dinâmico */}
            <p className="products-page-subtitle">
              Encontre botas, chapéus, roupas e acessórios das melhores marcas country.
            </p>
          </header>

          <div className="products-layout">
            <FilterSidebar
              filters={filters}
              onChange={handleFiltersChange}
              isOpen={sidebarOpen}
              onClose={() => setSidebarOpen(false)}
              onClear={() => { if (searchParams.toString()) router.push('/produtos'); }}
            />

            <div className="products-main">
              <SortBar
                total={sorted.length}
                sort={sort}
                onSort={(s) => { setSort(s); setPage(1); }}
                onOpenFilters={() => setSidebarOpen(true)}
              />

              <ProductGrid products={paginated} />

              {totalPages > 1 && (
                <Pagination
                  currentPage={page}
                  totalPages={totalPages}
                  onPageChange={handlePageChange}
                />
              )}
            </div>
          </div>

        </div>
      </main>

      <Footer />
      <WhatsAppButton />
    </>
  );
}