import type { MetadataRoute } from 'next';
import { absoluteUrl } from '@/lib/site';

// As páginas privadas também exigem login; aqui só evitamos visitas inúteis dos buscadores.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/api/', '/painel', '/minha-conta', '/pedidos', '/checkout', '/carrinho'] },
    sitemap: absoluteUrl('/sitemap.xml'),
  };
}
