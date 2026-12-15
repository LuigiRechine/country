import type { CartItem } from '@/types/cart';
import type { Product } from '@/types/product';
import { mainImage } from '@/lib/product-image';
import { toCents } from '@/lib/money';

/** Limite técnico por linha do carrinho (não é uma regra comercial). */
export const MAX_QUANTITY = 99;

export const clampQuantity = (value: number) =>
  Math.min(MAX_QUANTITY, Math.max(1, Math.trunc(value) || 1));

export function createCartItem(product: Product, cor: string, tamanho: string, quantidade = 1): CartItem {
  return {
    id: `${product.id}-${cor}-${tamanho}`,
    productId: product.id,
    nome: product.nome,
    marca: product.marca,
    imagem: mainImage(product.imagens),
    preco: product.preco,
    cor,
    tamanho,
    quantidade: clampQuantity(quantidade),
  };
}

export function addItem(items: CartItem[], item: CartItem): CartItem[] {
  if (!items.some((i) => i.id === item.id)) return [...items, item];
  return items.map((i) =>
    i.id === item.id ? { ...i, quantidade: clampQuantity(i.quantidade + item.quantidade) } : i,
  );
}

/**
 * Valida o que veio do navegador. Só produto, cor, tamanho e quantidade são
 * aproveitados: nome, preço e imagem vêm sempre do catálogo atual.
 */
export function restoreCart(data: unknown, catalog: Product[]): CartItem[] {
  if (!Array.isArray(data)) return [];
  return data.reduce<CartItem[]>((items, raw) => {
    if (!raw || typeof raw !== 'object') return items;
    const { productId, cor, tamanho, quantidade } = raw as Partial<CartItem>;
    const product = catalog.find((p) => p.id === productId);
    if (!product || typeof cor !== 'string' || typeof tamanho !== 'string') return items;
    if (!product.cores.includes(cor) || !product.tamanhos.includes(tamanho)) return items;
    if (typeof quantidade !== 'number' || quantidade < 1) return items;
    return addItem(items, createCartItem(product, cor, tamanho, quantidade));
  }, []);
}

export const cartSubtotalCents = (items: CartItem[]) =>
  items.reduce((total, i) => total + toCents(i.preco) * i.quantidade, 0);
