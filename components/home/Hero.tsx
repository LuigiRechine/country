'use client';

import Link from 'next/link';
import Image from 'next/image';
import { COMMERCE } from '@/config/commerce';
import '@/styles/hero.css';

export default function Hero() {
  return (
    <section className="hero">

      {/* Imagem de fundo via Next.js Image (otimizada: lazy load, WebP automático) */}
      <Image
        src="/hero.jpg"
        alt="Estação Country - Coleção 2026"
        fill
        preload
        sizes="100vw"
        style={{ objectFit: 'cover', objectPosition: 'center' }}
        className="hero-bg-image"
      />

      {/* Overlay escuro */}
      <div className="hero-overlay" />

      <div className="hero-content">

        {/* Badge */}
        <div className="hero-badge">
          NOVA COLEÇÃO 2026
        </div>

        {/* Título */}
        <h1 className="hero-title">
          ESTILO COUNTRY<br />DE VERDADE
        </h1>

        {/* Subtítulo */}
        <p className="hero-subtitle">
          Botas, roupas e acessórios premium.<br />
          As melhores marcas nacionais e importadas.
        </p>

        {/* Botão CTA — Link estilizado diretamente, sem <button> aninhado */}
        <Link href="/produtos?destaque=mais-vendidos" className="hero-button">
          CONFERIR OS MAIS VENDIDOS
        </Link>

        {/* Benefícios */}
        <p className="hero-benefits">
          <span>✓ Frete Grátis a partir de R$ {COMMERCE.freeShippingThresholdCents / 100} (Sul, Sudeste e Centro-Oeste)</span>
          <span>✓ Parcelamento em até {COMMERCE.maxCardInstallments}x</span>
        </p>
      </div>
    </section>
  );
}