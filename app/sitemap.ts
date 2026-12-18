import type { MetadataRoute } from 'next';
import { products } from '@/data/products';
import { absoluteUrl } from '@/lib/site';
import { productPath } from '@/lib/slug';

const PAGES = ['/', '/produtos', '/contato', '/envios', '/pagamentos', '/trocas-e-devolucoes', '/garantia', '/cancelamentos', '/privacidade'];

export default function sitemap(): MetadataRoute.Sitemap {
  return [...PAGES, ...products.map(productPath)].map((path) => ({ url: absoluteUrl(path) }));
}
