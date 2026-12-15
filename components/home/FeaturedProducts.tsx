'use client';

import { useRef, useState, useCallback, useEffect } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import ProductCard from '@/components/products/ProductCard';
import { products } from '@/data/products';
import '@/styles/featuredProducts.css';

const FEATURED_IDS = [1, 2, 3, 10];
const featuredProducts = products.filter((p) => FEATURED_IDS.includes(p.id));

export default function FeaturedProducts() {
  const trackRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(true);

  const [visibleCount, setVisibleCount] = useState(4); // 4 no SSR — igual ao servidor

useEffect(() => {
  function updateVisible() {
    if (window.innerWidth <= 600) setVisibleCount(1);
    else if (window.innerWidth <= 1024) setVisibleCount(2);
    else setVisibleCount(4);
  }
  updateVisible();
  window.addEventListener('resize', updateVisible);
  return () => window.removeEventListener('resize', updateVisible);
}, []);

const totalDots = Math.ceil(featuredProducts.length / visibleCount);

  const updateState = useCallback(() => {
  const track = trackRef.current;
  if (!track) return;
  const cardWidth = track.children[0]?.clientWidth ?? 0;
  const gap = 24;
  const currentIndex = Math.round(track.scrollLeft / (cardWidth + gap));
  setActiveIndex(Math.floor(currentIndex / visibleCount)); // ← usa o state
  setCanPrev(track.scrollLeft > 4);
  setCanNext(track.scrollLeft < track.scrollWidth - track.clientWidth - 4);
}, [visibleCount]); // ← dependência adicionada

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    track.addEventListener('scroll', updateState, { passive: true });
    updateState();
    return () => track.removeEventListener('scroll', updateState);
  }, [updateState]);

  function scrollBy(direction: 'prev' | 'next') {
  const track = trackRef.current;
  if (!track) return;
  const cardWidth = track.children[0]?.clientWidth ?? 280;
  const gap = 24;
  const amount = (cardWidth + gap) * visibleCount; // ← era getVisibleCount()
  track.scrollBy({ left: direction === 'next' ? amount : -amount, behavior: 'smooth' });
}

function scrollToIndex(dotIndex: number) {
  const track = trackRef.current;
  if (!track) return;
  const cardWidth = track.children[0]?.clientWidth ?? 280;
  const gap = 24;
  track.scrollTo({ left: dotIndex * visibleCount * (cardWidth + gap), behavior: 'smooth' }); // ← era getVisibleCount()
}

  return (
    <section className="featured-section">
      <div className="featured-container">

        <div className="featured-header">
          <div className="section-eyebrow">
            <span className="eyebrow-line" />
            <span className="eyebrow-text">Seleção Especial</span>
            <span className="eyebrow-line" />
          </div>
          <h2 className="featured-title">Produtos em Destaque</h2>
          <p className="featured-subtitle">
            Os produtos mais procurados por nossos clientes.
          </p>
        </div>

        <div className="featured-carousel-wrapper">
          {/* Seta anterior */}
          <button
            className="featured-arrow featured-arrow--prev"
            onClick={() => scrollBy('prev')}
            disabled={!canPrev}
            aria-label="Produtos anteriores"
          >
            <ChevronLeft size={20} strokeWidth={2} />
          </button>

          {/* Track rolável */}
          <div className="featured-track" ref={trackRef}>
            {featuredProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>

          {/* Seta próxima */}
          <button
            className="featured-arrow featured-arrow--next"
            onClick={() => scrollBy('next')}
            disabled={!canNext}
            aria-label="Próximos produtos"
          >
            <ChevronRight size={20} strokeWidth={2} />
          </button>
        </div>

        {/* Dots */}
        <div className="featured-dots" role="tablist" aria-label="Navegação do carrossel">
          {Array.from({ length: totalDots }).map((_, i) => (
            <button
              key={i}
              className={`featured-dot ${i === activeIndex ? 'featured-dot--active' : ''}`}
              onClick={() => scrollToIndex(i)}
              role="tab"
              aria-selected={i === activeIndex}
              aria-label={`Grupo ${i + 1}`}
            />
          ))}
        </div>

      </div>
    </section>
  );
}
