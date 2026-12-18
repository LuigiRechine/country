import { afterEach, describe, expect, it, vi } from 'vitest';
import robots from '@/app/robots';
import sitemap from '@/app/sitemap';
import { products } from '@/data/products';
import { siteUrl } from '@/lib/site';
import { productPath } from '@/lib/slug';
import { productJsonLd, toJsonLd } from '@/lib/structured-data';

afterEach(() => { vi.unstubAllEnvs(); });

describe('SEO técnico', () => {
  it('cada produto tem um endereço próprio', () => {
    const paths = products.map(productPath);
    expect(new Set(paths).size).toBe(products.length);
    for (const p of paths) expect(p).toMatch(/^\/produtos\/(?!\d+$)[a-z0-9-]+$/);
  });
  it('endereço do site: variável, domínio da Vercel ou erro claro', () => {
    vi.stubEnv('SITE_URL', 'https://www.loja.com.br/');
    expect(siteUrl()).toBe('https://www.loja.com.br');
    vi.stubEnv('SITE_URL', '');
    vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', 'loja.vercel.app');
    expect(siteUrl()).toBe('https://loja.vercel.app');
    vi.stubEnv('SITE_URL', 'javascript:alert(1)');
    expect(() => siteUrl()).toThrow(/SITE_URL/);
  });
  it('sitemap só tem páginas públicas; robots bloqueia as privadas', () => {
    const urls = sitemap().map((e) => e.url);
    expect(urls).toHaveLength(products.length + 9);
    expect(urls.join()).not.toMatch(/painel|minha-conta|checkout|pedidos|\/api|redefinir/);
    expect((robots().rules as { disallow: string[] }).disallow).toContain('/painel');
  });
  it('dados do produto sem nota nem estoque inventados', () => {
    const json = toJsonLd(productJsonLd(products[0]));
    expect(json).toContain('"priceCurrency":"BRL"');
    expect(json).not.toMatch(/rating|review|availability/i);
    expect(toJsonLd({ a: '</script>' })).not.toContain('</script>');
  });
});
