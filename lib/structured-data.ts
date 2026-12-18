// Dados estruturados (schema.org) para o Google. Só fatos confirmados: sem avaliações, sem
// disponibilidade (o estoque real depende do sistema da loja) e sem condições inventadas.
import { STORE } from '@/config/store';
import { toCents } from '@/lib/money';
import { mainImage, PLACEHOLDER_IMAGE } from '@/lib/product-image';
import { absoluteUrl, siteUrl } from '@/lib/site';
import { productPath } from '@/lib/slug';
import type { Product } from '@/types/product';

export const toJsonLd = (data: unknown) => JSON.stringify(data).replace(/</g, '\\u003c');

export const storeJsonLd = () => ({
  '@context': 'https://schema.org', '@type': 'ClothingStore', '@id': `${siteUrl()}/#loja`,
  name: STORE.name, legalName: STORE.legal.name, taxID: STORE.legal.cnpj, url: siteUrl(), logo: absoluteUrl('/logo.png'), image: absoluteUrl('/hero.jpg'),
  email: STORE.email, telephone: STORE.phone.href.replace('tel:', ''),
  address: {
    '@type': 'PostalAddress', streetAddress: `${STORE.address.street}, ${STORE.address.number}`,
    addressLocality: STORE.address.city, addressRegion: STORE.address.state, postalCode: STORE.address.cep, addressCountry: 'BR',
  },
});

export function productJsonLd(product: Product) {
  const url = absoluteUrl(productPath(product));
  const image = mainImage(product.imagens);
  return [
    {
      '@context': 'https://schema.org', '@type': 'Product', name: product.nome, description: product.descricao,
      brand: { '@type': 'Brand', name: product.marca }, category: product.categoria, sku: String(product.id).padStart(6, '0'), url,
      ...(image === PLACEHOLDER_IMAGE ? {} : { image: absoluteUrl(image) }),
      offers: { '@type': 'Offer', url, priceCurrency: 'BRL', price: (toCents(product.preco) / 100).toFixed(2), seller: { '@type': 'Organization', name: STORE.name } },
    },
    {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList',
      itemListElement: [
        { name: 'Início', item: siteUrl() },
        { name: product.categoria, item: absoluteUrl(`/produtos?categoria=${encodeURIComponent(product.categoria)}`) },
        { name: product.nome, item: url },
      ].map((e, i) => ({ '@type': 'ListItem', position: i + 1, ...e })),
    },
  ];
}
