import type { Product } from '@/types/product';
import type { ProductFilters, SortOption } from '@/types/filters';

export interface UrlFilters {
  genero?: string | null;
  categoria?: string | null;
  marca?: string | null;
  busca?: string | null;
  destaque?: string | null;
}

const normalize = (text: string) =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export function filterProducts(products: Product[], filters: ProductFilters, url: UrlFilters = {}) {
  const terms = normalize(url.busca ?? '').split(/\s+/).filter(Boolean);
  const colors = filters.cores.map((c) => c.toLowerCase());

  return products.filter((p) => {
    if (url.genero && p.genero !== url.genero) return false;
    if (url.categoria && p.categoria !== url.categoria) return false;
    if (url.marca && p.marca !== url.marca) return false;
    if (url.destaque === 'mais-vendidos' && p.destaque !== 'Mais Vendido') return false;
    if (terms.length) {
      const haystack = normalize(`${p.nome} ${p.marca} ${p.categoria} ${p.genero}`);
      if (!terms.every((t) => haystack.includes(t))) return false;
    }
    if (filters.generos.length && !filters.generos.includes(p.genero)) return false;
    if (filters.categorias.length && !filters.categorias.includes(p.categoria)) return false;
    if (filters.marcas.length && !filters.marcas.includes(p.marca)) return false;
    if (p.preco < filters.precoMin || p.preco > filters.precoMax) return false;
    if (colors.length && !p.cores.some((c) => colors.includes(c.toLowerCase()))) return false;
    if (filters.tamanhos.length && !p.tamanhos.some((t) => filters.tamanhos.includes(t))) return false;
    return true;
  });
}

const discount = (p: Product) => (p.precoAntigo ? (p.precoAntigo - p.preco) / p.precoAntigo : 0);

export function sortProducts(products: Product[], sort: SortOption) {
  const list = [...products];
  const bestSeller = (p: Product) => Number(p.destaque === 'Mais Vendido');
  switch (sort) {
    case 'menor-preco': return list.sort((a, b) => a.preco - b.preco);
    case 'maior-preco': return list.sort((a, b) => b.preco - a.preco);
    case 'mais-recentes': return list.sort((a, b) => b.id - a.id);
    case 'maior-desconto': return list.sort((a, b) => discount(b) - discount(a));
    case 'a-z': return list.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    default: return list.sort((a, b) => bestSeller(b) - bestSeller(a) || b.avaliacao - a.avaliacao);
  }
}

const LETTER_SIZES = ['PP', 'P', 'M', 'G', 'GG', 'XGG'];

export function availableSizes(products: Product[]) {
  const sizes = [...new Set(products.flatMap((p) => p.tamanhos))];
  const rank = (s: string) => (LETTER_SIZES.includes(s) ? LETTER_SIZES.indexOf(s) : 100 + Number(s));
  return sizes.sort((a, b) => rank(a) - rank(b));
}

export const availableBrands = (products: Product[]) =>
  [...new Set(products.map((p) => p.marca))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
