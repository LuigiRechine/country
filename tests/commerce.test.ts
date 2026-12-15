import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { COMMERCE } from '@/config/commerce';
import { products } from '@/data/products';
import { addItem, cartSubtotalCents, createCartItem, MAX_QUANTITY, restoreCart } from '@/lib/cart';
import { availableBrands, filterProducts, sortProducts } from '@/lib/catalog';
import { orderMessage } from '@/lib/order-message';
import { orderTotals, pixPriceCents, productionTimeLabel } from '@/lib/pricing';
import { PLACEHOLDER_IMAGE, productImages } from '@/lib/product-image';
import { isValidCep, quoteShipping } from '@/lib/shipping';
import { whatsappUrl } from '@/lib/whatsapp';
import type { ProductFilters } from '@/types/filters';

const NO_FILTERS: ProductFilters = {
  categorias: [], generos: [], marcas: [], precoMin: 0, precoMax: 2000, cores: [], tamanhos: [],
};
const boot = products[0];

describe('frete', () => {
  it('é grátis a partir de R$ 399,00', () => {
    expect(quoteShipping({ subtotalCents: 39900 }).status).toBe('free');
    expect(quoteShipping({ subtotalCents: 39899 }).status).not.toBe('free');
  });
  it('fica pendente enquanto o valor não for configurado', () => {
    expect(COMMERCE.paidShippingFeeCents).toBeNull();
    expect(quoteShipping({ subtotalCents: 1000 })).toEqual({ status: 'pending', amountCents: null });
    expect(orderTotals(1000).totalCents).toBe(1000);
  });
  it('usa o valor quando ele for informado', () => {
    expect(quoteShipping({ subtotalCents: 1000 }, 2500)).toEqual({ status: 'paid', amountCents: 2500 });
  });
  it('valida CEP', () => {
    expect(isValidCep('18200-170')).toBe(true);
    expect(isValidCep('1820017')).toBe(false);
    expect(isValidCep('abc18200170')).toBe(false);
  });
});

describe('pagamento', () => {
  it('aplica 5% no PIX, apenas nos produtos', () => {
    expect(pixPriceCents(10000)).toBe(9500);
    expect(orderTotals(50000, 'pix').totalCents).toBe(47500);
    expect(orderTotals(50000, 'card').totalCents).toBe(50000);
  });
  it('oferece só PIX e cartão em até 10x', () => {
    expect(COMMERCE.paymentMethods).toEqual(['pix', 'card']);
    expect(COMMERCE.maxCardInstallments).toBe(10);
  });
  it('não inventa prazo de produção', () => {
    expect(productionTimeLabel()).toBeNull();
    expect(productionTimeLabel(7)).toContain('7 dias');
  });
});

describe('carrinho', () => {
  const item = createCartItem(boot, boot.cores[0], '38', 2);

  it('soma linhas iguais e respeita o limite', () => {
    expect(addItem([item], item)[0].quantidade).toBe(4);
    expect(addItem([item], { ...item, quantidade: 500 })[0].quantidade).toBe(MAX_QUANTITY);
    expect(cartSubtotalCents([item])).toBe(109980);
  });
  it('ignora preço adulterado no navegador', () => {
    expect(restoreCart([{ ...item, preco: 1 }], products)[0].preco).toBe(boot.preco);
  });
  it('descarta dados inválidos', () => {
    expect(restoreCart({ a: 1 }, products)).toEqual([]);
    expect(restoreCart([null, { productId: 999 }, { ...item, tamanho: '99' }, { ...item, quantidade: -1 }], products)).toEqual([]);
  });
  it('gera a mensagem do pedido com os mesmos totais', () => {
    const message = orderMessage([item], {
      nome: 'Teste', cep: '18200170', rua: 'Rua A', numero: '1', bairro: 'Centro', cidade: 'Itapetininga', estado: 'SP',
    }, 'pix').replace(/\u00a0/g, ' ');
    expect(message).toContain('Desconto PIX: -R$ 54,99');
    expect(message).toContain('Frete: Grátis');
    expect(message).toContain('Total: R$ 1.044,81');
  });
});

describe('catálogo e imagens', () => {
  it('busca sem depender de acentos', () => {
    expect(filterProducts(products, NO_FILTERS, { busca: 'chapeu' }).every((p) => p.categoria === 'Chapéus')).toBe(true);
    expect(filterProducts(products, NO_FILTERS, { busca: 'chapeu' }).length).toBe(3);
  });
  it('filtra os mais vendidos e a cor sem diferenciar maiúsculas', () => {
    expect(filterProducts(products, NO_FILTERS, { destaque: 'mais-vendidos' }).map((p) => p.id)).toEqual([1, 5, 12]);
    expect(filterProducts(products, { ...NO_FILTERS, cores: ['#1E3A8A'] }).map((p) => p.id)).toContain(6);
  });
  it('lista todas as marcas e não altera a lista original ao ordenar', () => {
    expect(availableBrands(products)).toContain('Stetson');
    sortProducts(products, 'menor-preco');
    expect(products[0].id).toBe(1);
  });
  it('tem arquivo para toda foto cadastrada e placeholder para as ausentes', () => {
    for (const p of products) for (const img of productImages(p.imagens)) expect(existsSync(join('public', img)), img).toBe(true);
    expect(products.filter((p) => productImages(p.imagens)[0] === PLACEHOLDER_IMAGE)).toHaveLength(6);
  });
});

describe('contato', () => {
  it('usa apenas o WhatsApp oficial no código', () => {
    expect(whatsappUrl()).toContain('https://wa.me/5515981335846?');
    const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
      const path = join(dir, f);
      return statSync(path).isDirectory() ? walk(path) : [path];
    });
    const source = ['app', 'components', 'config', 'lib', 'context', 'data'].flatMap(walk)
      .filter((f) => /\.tsx?$/.test(f)).map((f) => readFileSync(f, 'utf8')).join('\n');
    expect(source).not.toMatch(/SEUNUMERO|99758|troque\.app/);
    expect([...source.matchAll(/wa\.me\/(\d+)/g)].every((m) => m[1] === '5515981335846')).toBe(true);
    expect(source).not.toMatch(/Boleto Bancário|12x|10x sem juros/);
  });
});
