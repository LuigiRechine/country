'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useCart } from '@/context/CartContext';
import { COMMERCE } from '@/config/commerce';
import { STORE } from '@/config/store';
import { MAX_QUANTITY } from '@/lib/cart';
import { formatBRL, toCents } from '@/lib/money';
import { installmentsLabel, pixPriceCents, productionTimeLabel } from '@/lib/pricing';
import { isValidCep, normalizeCep, quoteShipping } from '@/lib/shipping';
import { whatsappUrl } from '@/lib/whatsapp';
import type { Product } from '@/types/product';
import '@/styles/info.css';

type Props = {
  product: Product;
};

export default function ProductInfo({ product }: Props) {
  const { addToCart } = useCart();
  const [selectedSize, setSelectedSize] = useState('');
  const [selectedColor, setSelectedColor] = useState(product.cores[0]);
  const [quantity, setQuantity] = useState(1);
  const [feedback, setFeedback] = useState<'missing-size' | 'added' | null>(null);
  const [cep, setCep] = useState('');
  const [cepResult, setCepResult] = useState<'invalid' | 'valid' | null>(null);

  const priceCents = toCents(product.preco);
  const shipping = quoteShipping({ subtotalCents: priceCents * quantity, cep });
  const production = productionTimeLabel();
  const fullStars = Math.floor(product.avaliacao);

  const handleBuy = () => {
    if (!selectedSize) {
      setFeedback('missing-size');
      return;
    }
    addToCart(product, selectedColor, selectedSize, quantity);
    setFeedback('added');
  };

  return (
    <div className="product-info">
      <nav className="breadcrumb" aria-label="Navegação estrutural">
        <Link href="/">Início</Link> &gt;{' '}
        <Link href={`/produtos?categoria=${encodeURIComponent(product.categoria)}`}>{product.categoria}</Link>
      </nav>

      <h1 className="product-title">{product.nome}</h1>

      <div className="brand-info">
        Marca: <strong>{product.marca}</strong> • Código: {product.id.toString().padStart(6, '0')}
      </div>

      <div className="rating" aria-label={`${product.avaliacao} de 5 estrelas`}>
        {'★'.repeat(fullStars)}{'☆'.repeat(5 - fullStars)} {product.avaliacao}
      </div>

      {/* Preços */}
      <div className="price-section">
        {product.precoAntigo && (
          <span className="old-price">{formatBRL(toCents(product.precoAntigo))}</span>
        )}
        <span className="current-price">{formatBRL(priceCents)}</span>
        <div className="pix-price">
          ou {formatBRL(pixPriceCents(priceCents))} no PIX ({COMMERCE.pixDiscountPercent}% OFF)
        </div>
        <div className="installments">{installmentsLabel()}</div>
        {production && <div className="installments">{production}</div>}
      </div>

      {/* Cores */}
      <div className="option-group">
        <span className="option-label">Cor:</span>
        <div className="color-options">
          {product.cores.map((cor, i) => (
            <button
              key={cor}
              type="button"
              className={`color-dot ${selectedColor === cor ? 'selected' : ''}`}
              style={{ backgroundColor: cor }}
              onClick={() => { setSelectedColor(cor); setFeedback(null); }}
              aria-label={`Cor ${i + 1}`}
              aria-pressed={selectedColor === cor}
            />
          ))}
        </div>
      </div>

      {/* Tamanhos */}
      <div className="option-group">
        <span className="option-label">Tamanho: <span className="selected-size">{selectedSize || 'Selecione'}</span></span>
        <div className="size-options">
          {product.tamanhos.map((tam) => (
            <button
              key={tam}
              type="button"
              className={`size-btn ${selectedSize === tam ? 'selected' : ''}`}
              onClick={() => { setSelectedSize(tam); setFeedback(null); }}
              aria-pressed={selectedSize === tam}
            >
              {tam}
            </button>
          ))}
        </div>
      </div>

      {/* Quantidade + Comprar */}
      <div className="buy-section">
        <div className="quantity-selector">
          <button type="button" aria-label="Diminuir quantidade" onClick={() => setQuantity(Math.max(1, quantity - 1))}>-</button>
          <span>{quantity}</span>
          <button type="button" aria-label="Aumentar quantidade" onClick={() => setQuantity(Math.min(MAX_QUANTITY, quantity + 1))}>+</button>
        </div>

        <button type="button" className="buy-btn" onClick={handleBuy}>
          COMPRAR
        </button>
      </div>

      <div className="buy-feedback" role="status">
        {feedback === 'missing-size' && <p className="buy-feedback-error">Selecione um tamanho para continuar.</p>}
        {feedback === 'added' && (
          <p className="buy-feedback-ok">
            Produto adicionado ao carrinho. <Link href="/carrinho">Ver carrinho</Link>
          </p>
        )}
      </div>

      {/* Frete */}
      <div className="shipping-section">
        <h4>🚚 Meios de Envio</h4>
        <form
          className="cep-box"
          noValidate
          onSubmit={(e) => { e.preventDefault(); setCepResult(isValidCep(cep) ? 'valid' : 'invalid'); }}
        >
          <input
            type="text"
            inputMode="numeric"
            autoComplete="postal-code"
            placeholder="Seu CEP"
            aria-label="CEP"
            maxLength={9}
            className="cep-input"
            value={cep}
            onChange={(e) => { setCep(normalizeCep(e.target.value)); setCepResult(null); }}
          />
          <button type="submit" className="calculate-btn">CALCULAR</button>
        </form>
        <p className="cep-result" role="status">
          {cepResult === 'invalid' && 'Digite um CEP com 8 números.'}
          {cepResult === 'valid' && shipping.status === 'free' && 'Frete grátis para esta quantidade.'}
          {cepResult === 'valid' && shipping.status === 'paid' && `Frete: ${formatBRL(shipping.amountCents)}`}
          {cepResult === 'valid' && shipping.status === 'pending' && (
            <>
              O cálculo por CEP ainda não está disponível.{' '}
              <a href={whatsappUrl(`Olá! Gostaria de saber o frete de "${product.nome}" para o CEP ${cep}.`)} target="_blank" rel="noopener noreferrer">
                Consulte pelo WhatsApp
              </a>.
            </>
          )}
        </p>
        <a href={STORE.links.cepSearch} target="_blank" rel="noopener noreferrer" className="cep-link">
          Não sei meu CEP
        </a>
      </div>
    </div>
  );
}
