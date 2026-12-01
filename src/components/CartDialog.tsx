import {money} from '../lib/money';
import type {CartItem} from '../lib/cart';
import type {Product, ProductId} from '../lib/products';
import Dialog from './Dialog';

type Props = {
  open: boolean;
  onClose: () => void;
  cart: CartItem[];
  products: Product[];
  onRemove: (id: ProductId) => void;
  onCheckout: () => void;
};

export default function CartDialog({open, onClose, cart, products, onRemove, onCheckout}: Props) {
  // Solo se muestran ítems de productos que existen en el catálogo actual.
  const lines = cart.flatMap(item => {
    const product = products.find(p => p.id === item.id);
    return product ? [{item, product}] : [];
  });
  const total = lines.reduce((n, {item, product}) => n + product.total * item.qty, 0);
  return (
    <Dialog id="shopping-cart" aria-label="Carrito de compras" open={open} onClose={onClose}>
      <button type="button" className="close" id="cart-close" aria-label="Cerrar carrito" onClick={onClose}>×</button>
      <h2>Tu carrito</h2>
      <div id="cart-lines">
        {lines.length === 0
          ? 'Tu carrito está vacío.'
          : lines.map(({item, product}) => (
              <div className="cart-line" key={item.id}>
                <span>{product.name} × {item.qty}</span>
                <strong>{money(product.total * item.qty)}</strong>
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
      <button className="button" id="start-customer" disabled={lines.length === 0} onClick={onCheckout}>
        Completar datos del pedido
      </button>
    </Dialog>
  );
}
