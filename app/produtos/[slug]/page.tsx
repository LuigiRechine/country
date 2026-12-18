import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { STORE } from '@/config/store';
import { products } from '@/data/products';
import { mainImage, PLACEHOLDER_IMAGE } from '@/lib/product-image';
import { productPath, slugify } from '@/lib/slug';
import { productJsonLd, toJsonLd } from '@/lib/structured-data';
import ProductImageGallery from '@/components/product/ProductImageGallery';
import ProductInfo from '@/components/product/ProductInfo';
import ProductCard from '@/components/products/ProductCard';
import DescriptionSection from '@/components/product/DescriptionSection';
import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import WhatsAppButton from '@/components/layout/WhatsAppButton';
import '@/styles/produtosId.css';

const findProduct = (slug: string) => products.find((p) => slugify(p.nome) === slug);

export const generateStaticParams = () => products.map((p) => ({ slug: slugify(p.nome) }));

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const product = findProduct((await params).slug);
  if (!product) return {};
  const description = product.descricao.replace(/\s+/g, ' ').slice(0, 160);
  const image = mainImage(product.imagens);
  return {
    title: product.nome,
    description,
    alternates: { canonical: productPath(product) },
    openGraph: {
      title: product.nome, description, url: productPath(product), type: 'website', locale: 'pt_BR', siteName: STORE.name,
      images: [{ url: image === PLACEHOLDER_IMAGE ? '/hero.jpg' : image, alt: product.nome }],
    },
  };
}

export default async function ProductDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  // Endereços antigos (/produtos/1) continuam funcionando.
  const old = /^\d+$/.test(slug) ? products.find((p) => String(p.id) === slug) : undefined;
  if (old) permanentRedirect(productPath(old));
  const product = findProduct(slug);

  if (!product) {
    notFound();
  }

  const relatedProducts = products
    .filter(p => p.categoria === product.categoria && p.id !== product.id)
    .slice(0, 4);

  return (
    <div className='produto-page'>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: toJsonLd(productJsonLd(product)) }} />
      <Navbar />
      <div className="product-detail-page">
        <div className="product-main">
          
          {/* Imagem + Descrição (em mobile a descrição vem depois) */}
          <div className="esquerda">
            <ProductImageGallery key={product.id} imagens={product.imagens} nome={product.nome} />
            
            {/* Descrição só aparece aqui no desktop */}
            <div className="description-desktop">
              <DescriptionSection descricao={product.descricao} />
            </div>
          </div>
          
          {/* Detalhes do produto (preço, variações, comprar) */}
          <ProductInfo key={product.id} product={product} />

          {/* Descrição no Mobile - aparece depois dos detalhes */}
          <div className="description-mobile">
            <DescriptionSection descricao={product.descricao} />
          </div>

        </div>

        {/* Produtos Relacionados */}
        <section className="related-section">
          <h2>Você também pode gostar</h2>
          <div className="related-grid">
            {relatedProducts.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>

      </div>
      <Footer />
      <WhatsAppButton />
    </div>
  );
}