import {beforeEach, describe, expect, it} from 'vitest';
import {addToCart, cartCount, CART_KEY, readCart, removeFromCart} from './cart';
import {defaultProducts, finalPrice, isPayable} from './products';

describe('carrito', () => {
  beforeEach(() => localStorage.clear());

  it('suma cantidades del mismo plan con tope de 99', () => {
    let cart = addToCart([], 0, 2);
    cart = addToCart(cart, 0, 3);
    expect(cart).toEqual([{id: 0, qty: 5}]);
    expect(addToCart(cart, 0, 98)).toEqual([{id: 0, qty: 99}]);
  });

  it('rechaza cantidades inválidas', () => {
    expect(addToCart([], 0, 0)).toEqual([]);
    expect(addToCart([], 0, 1.5)).toEqual([]);
    expect(addToCart([], 0, 100)).toEqual([]);
  });

  it('quita un plan y cuenta unidades', () => {
    const cart = [{id: 0, qty: 2}, {id: 3, qty: 1}];
    expect(cartCount(cart)).toBe(3);
    expect(removeFromCart(cart, 0)).toEqual([{id: 3, qty: 1}]);
  });

  it('lee el carrito guardado con la misma clave de siempre y descarta basura', () => {
    localStorage.setItem(CART_KEY, JSON.stringify([{id: 1, qty: 2}, {id: 9, qty: 1}, {id: 0, qty: 0}, {id: 2, qty: 'x'}]));
    expect(readCart()).toEqual([{id: 1, qty: 2}]);
    localStorage.setItem(CART_KEY, 'no es json');
    expect(readCart()).toEqual([]);
  });
});

describe('precios y pago', () => {
  it('los valores de respaldo coinciden con los precios aprobados', () => {
    expect(defaultProducts.map(p => p.total)).toEqual([220150, 594405, 390240, 146000]);
    expect(finalPrice(259000, 15, 0)).toBe(220150);
  });

  it('solo los planes de 1 mes se pagan con pago único', () => {
    expect(isPayable([0, 3])).toBe(true);
    expect(isPayable([0, 1])).toBe(false);
    expect(isPayable([])).toBe(false);
  });
});
