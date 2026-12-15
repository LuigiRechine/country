'use client';

// context/CartContext.tsx
// Gerencia o estado global do carrinho.
// Persiste no localStorage para sobreviver a recarregamentos.

import { createContext, useContext, useEffect, useReducer, useCallback } from 'react';
import type { CartItem } from '@/types/cart';
import type { Product } from '@/types/product';
import { products } from '@/data/products';
import { addItem, cartSubtotalCents, clampQuantity, createCartItem, restoreCart } from '@/lib/cart';

// ─── Estado e ações ───────────────────────────────────────────────────────────

interface CartState {
  items: CartItem[];
  /** Falso até o carrinho salvo ser lido do navegador. */
  hydrated: boolean;
}

type CartAction =
  | { type: 'ADD_ITEM';    item: CartItem }
  | { type: 'REMOVE_ITEM'; id: string }
  | { type: 'INCREMENT';   id: string }
  | { type: 'DECREMENT';   id: string }
  | { type: 'CLEAR' }
  | { type: 'LOAD';        items: CartItem[] };

function cartReducer(state: CartState, action: CartAction): CartState {
  switch (action.type) {

    case 'LOAD':
      return { items: action.items, hydrated: true };

    case 'ADD_ITEM':
      return { ...state, items: addItem(state.items, action.item) };

    case 'REMOVE_ITEM':
      return { ...state, items: state.items.filter((i) => i.id !== action.id) };

    case 'INCREMENT':
      return {
        ...state,
        items: state.items.map((i) =>
          i.id === action.id ? { ...i, quantidade: clampQuantity(i.quantidade + 1) } : i
        ),
      };

    case 'DECREMENT':
      return {
        ...state,
        items: state.items
          .map((i) =>
            i.id === action.id ? { ...i, quantidade: i.quantidade - 1 } : i
          )
          .filter((i) => i.quantidade > 0),
      };

    case 'CLEAR':
      return { ...state, items: [] };

    default:
      return state;
  }
}

// ─── Interface do contexto ────────────────────────────────────────────────────

interface CartContextValue {
  items: CartItem[];
  totalItens: number;
  subtotalCents: number;
  hydrated: boolean;
  addToCart: (product: Product, cor: string, tamanho: string, quantidade?: number) => void;
  removeFromCart: (id: string) => void;
  increment: (id: string) => void;
  decrement: (id: string) => void;
  clearCart: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

// ─── Provider ─────────────────────────────────────────────────────────────────

const STORAGE_KEY = 'estacao-country-cart';

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(cartReducer, { items: [], hydrated: false });

  // Carrega do localStorage uma única vez após montar
  useEffect(() => {
    let saved: unknown = [];
    try {
      saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    } catch {
      // armazenamento indisponível ou corrompido: começa vazio
    }
    dispatch({ type: 'LOAD', items: restoreCart(saved, products) });
  }, []);

  // Persiste somente depois da leitura, para não sobrescrever o carrinho salvo
  useEffect(() => {
    if (!state.hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.items));
    } catch {
      // sem armazenamento: o carrinho vale só para esta visita
    }
  }, [state.items, state.hydrated]);

  const addToCart = useCallback(
    (product: Product, cor: string, tamanho: string, quantidade = 1) => {
      dispatch({ type: 'ADD_ITEM', item: createCartItem(product, cor, tamanho, quantidade) });
    },
    []
  );

  const removeFromCart = useCallback((id: string) => {
    dispatch({ type: 'REMOVE_ITEM', id });
  }, []);

  const increment = useCallback((id: string) => {
    dispatch({ type: 'INCREMENT', id });
  }, []);

  const decrement = useCallback((id: string) => {
    dispatch({ type: 'DECREMENT', id });
  }, []);

  const clearCart = useCallback(() => {
    dispatch({ type: 'CLEAR' });
  }, []);

  const totalItens = state.items.reduce((acc, i) => acc + i.quantidade, 0);
  const subtotalCents = cartSubtotalCents(state.items);

  return (
    <CartContext.Provider
      value={{ items: state.items, totalItens, subtotalCents, hydrated: state.hydrated, addToCart, removeFromCart, increment, decrement, clearCart }}
    >
      {children}
    </CartContext.Provider>
  );
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart deve ser usado dentro de <CartProvider>');
  return ctx;
}
