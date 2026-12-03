import {useCallback, useEffect, useState} from 'react';
import {toProductId, type ProductId} from '../../shared/model.mjs';

export const CART_KEY = 'bbbox-cabal-cart';
export type CartItem = {id: ProductId; qty: number};

/**
 * Lee el carrito guardado y descarta entradas inválidas.
 * Los carritos viejos guardaban la posición del producto (0 a 3): se convierten al id estable.
 */
export function readCart(): CartItem[] {
  try {
    const raw = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    const out: CartItem[] = [];
    for (const x of raw) {
      const id = toProductId(x?.id);
      if (!id || !Number.isInteger(x.qty) || x.qty < 1 || x.qty > 99 || out.some(y => y.id === id)) continue;
      out.push({id, qty: x.qty});
    }
    return out;
  } catch {
    return [];
  }
}

export function addToCart(cart: CartItem[], id: ProductId, qty: number): CartItem[] {
  if (!Number.isInteger(qty) || qty < 1 || qty > 99) return cart;
  const found = cart.find(x => x.id === id);
  return found ? cart.map(x => (x.id === id ? {...x, qty: Math.min(99, x.qty + qty)} : x)) : [...cart, {id, qty}];
}

export const removeFromCart = (cart: CartItem[], id: ProductId) => cart.filter(x => x.id !== id);
export const cartCount = (cart: CartItem[]) => cart.reduce((n, x) => n + x.qty, 0);

export function useCart() {
  const [cart, setCart] = useState<CartItem[]>(() => readCart());
  useEffect(() => {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(cart));
    } catch {
      /* sin almacenamiento: el carrito vive solo en memoria */
    }
  }, [cart]);
  const add = useCallback((id: ProductId, qty: number) => setCart(c => addToCart(c, id, qty)), []);
  const remove = useCallback((id: ProductId) => setCart(c => removeFromCart(c, id)), []);
  return {cart, add, remove};
}
