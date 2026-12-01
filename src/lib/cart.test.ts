import {beforeEach, describe, expect, it} from 'vitest';
import {addToCart, cartCount, CART_KEY, readCart, removeFromCart} from './cart';
import {defaultProducts, finalPrice, isPayable} from './products';

describe('carrito', () => {
  beforeEach(() => localStorage.clear());

  it('suma cantidades del mismo plan con tope de 99', () => {
    let cart = addToCart([], 'kluxury-1m', 2);
    cart = addToCart(cart, 'kluxury-1m', 3);
    expect(cart).toEqual([{id: 'kluxury-1m', qty: 5}]);
    expect(addToCart(cart, 'kluxury-1m', 98)).toEqual([{id: 'kluxury-1m', qty: 99}]);
  });

  it('rechaza cantidades inválidas', () => {
    expect(addToCart([], 'kluxury-1m', 0)).toEqual([]);
    expect(addToCart([], 'kluxury-1m', 1.5)).toEqual([]);
    expect(addToCart([], 'kluxury-1m', 100)).toEqual([]);
  });

  it('quita un plan y cuenta unidades', () => {
    const cart = [{id: 'kluxury-1m' as const, qty: 2}, {id: 'kdeluxe-1m' as const, qty: 1}];
    expect(cartCount(cart)).toBe(3);
    expect(removeFromCart(cart, 'kluxury-1m')).toEqual([{id: 'kdeluxe-1m', qty: 1}]);
  });

  it('lee el carrito guardado con ids estables y descarta basura', () => {
    localStorage.setItem(CART_KEY, JSON.stringify([{id: 'kluxury-3m', qty: 2}, {id: 'nope', qty: 1}, {id: 'kdeluxe-1m', qty: 0}, {id: 'kdeluxe-3m', qty: 'x'}]));
    expect(readCart()).toEqual([{id: 'kluxury-3m', qty: 2}]);
    localStorage.setItem(CART_KEY, 'no es json');
    expect(readCart()).toEqual([]);
  });

  it('convierte los carritos viejos (posición numérica) al id estable', () => {
    localStorage.setItem(CART_KEY, JSON.stringify([{id: 1, qty: 2}, {id: 3, qty: 1}, {id: 9, qty: 1}]));
    expect(readCart()).toEqual([{id: 'kluxury-3m', qty: 2}, {id: 'kdeluxe-1m', qty: 1}]);
  });
});

describe('precios y pago', () => {
  it('los valores de respaldo coinciden con los precios aprobados', () => {
    expect(defaultProducts.map(p => [p.id, p.total])).toEqual([
      ['kluxury-1m', 220150], ['kluxury-3m', 594405], ['kdeluxe-3m', 390240], ['kdeluxe-1m', 146000]
    ]);
    expect(finalPrice(259000, 15, 0)).toBe(220150);
  });

  it('solo los planes de 1 mes se pagan con pago único', () => {
    expect(isPayable(['kluxury-1m', 'kdeluxe-1m'])).toBe(true);
    expect(isPayable(['kluxury-1m', 'kluxury-3m'])).toBe(false);
    expect(isPayable([])).toBe(false);
  });
});
