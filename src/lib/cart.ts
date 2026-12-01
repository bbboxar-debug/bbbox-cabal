import {useCallback, useEffect, useState} from 'react';

export const CART_KEY = 'bbbox-cabal-cart';
export type CartItem = {id: number; qty: number};

/** Lee el carrito guardado; ignora entradas inválidas (mismas reglas que la landing original). */
export function readCart(maxId = 3): CartItem[] {
  try {
    const raw = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
    return Array.isArray(raw)
      ? raw.filter((x: any) => Number.isInteger(x?.id) && x.id >= 0 && x.id <= maxId && Number.isInteger(x.qty) && x.qty > 0 && x.qty <= 99)
      : [];
  } catch {
    return [];
  }
}

export function addToCart(cart: CartItem[], id: number, qty: number): CartItem[] {
  if (!Number.isInteger(qty) || qty < 1 || qty > 99) return cart;
  const found = cart.find(x => x.id === id);
  return found ? cart.map(x => (x.id === id ? {...x, qty: Math.min(99, x.qty + qty)} : x)) : [...cart, {id, qty}];
}

export const removeFromCart = (cart: CartItem[], id: number) => cart.filter(x => x.id !== id);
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
  const add = useCallback((id: number, qty: number) => setCart(c => addToCart(c, id, qty)), []);
  const remove = useCallback((id: number) => setCart(c => removeFromCart(c, id)), []);
  return {cart, add, remove};
}
