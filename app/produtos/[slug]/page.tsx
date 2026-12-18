// app/produtos/[id]/page.tsx
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { products } from '@/data/products';
import ProductImageGallery from '@/components/product/ProductImageGallery';
import ProductInfo from '@/components/product/ProductInfo';
import ProductCard from '@/components/products/ProductCard';
import DescriptionSection from '@/components/product/DescriptionSection';
import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import WhatsAppButton from '@/components/layout/WhatsAppButton';
import '@/styles/produtosId.css';

const findProduct = (id: string) => products.find((p) => String(p.id) === id);

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const product = findProduct((await params).id);
  return product ? { title: product.nome, description: product.descricao.slice(0, 160) } : {};
}

export default async function ProductDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const product = findProduct(id);

  if (!product) {
    notFound();
  }

  const relatedProducts = products
    .filter(p => p.categoria === product.categoria && p.id !== product.id)
    .slice(0, 4);

  return (
    <div className='produto-page'>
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