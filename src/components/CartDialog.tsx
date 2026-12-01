import {money} from '../lib/money';
import type {CartItem} from '../lib/cart';
import type {Product} from '../lib/products';
import Dialog from './Dialog';

type Props = {
  open: boolean;
  onClose: () => void;
  cart: CartItem[];
  products: Product[];
  onRemove: (id: number) => void;
  onCheckout: () => void;
};

export default function CartDialog({open, onClose, cart, products, onRemove, onCheckout}: Props) {
  const total = cart.reduce((n, x) => n + products[x.id].total * x.qty, 0);
  return (
    <Dialog id="shopping-cart" aria-label="Carrito de compras" open={open} onClose={onClose}>
      <button type="button" className="close" id="cart-close" aria-label="Cerrar carrito" onClick={onClose}>×</button>
      <h2>Tu carrito</h2>
      <div id="cart-lines">
        {cart.length === 0
          ? 'Tu carrito está vacío.'
          : cart.map(item => (
              <div className="cart-line" key={item.id}>
                <span>{products[item.id].name} × {item.qty}</span>
                <strong>{money(products[item.id].total * item.qty)}</strong>
                <button type="button" onClick={() => onRemove(item.id)}>Quitar</button>
              </div>
            ))}
      </div>
      <div className="cart-total-row">
        <span>Subtotal</span>
        <strong id="cart-total">{money(total)}</strong>
      </div>
      <p className="cart-preview-note">
        El envío se cotiza por separado. Los cobros por Payway todavía no están habilitados; agregar productos no confirma una compra.
      </p>
      <button className="button" id="start-customer" disabled={cart.length === 0} onClick={onCheckout}>
        Completar datos del pedido
      </button>
    </Dialog>
  );
}
