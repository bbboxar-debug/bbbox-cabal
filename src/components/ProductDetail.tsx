import {useState, type FormEvent} from 'react';
import descriptions from '../data/descriptions';
import galleries from '../data/galleries';
import {money} from '../lib/money';
import {monthLabel, type Product, type ProductId} from '../lib/products';

const WHATSAPP = 'https://wa.me/5491126281702?text=';

type Props = {product: Product; onAdd: (id: ProductId, qty: number) => void; onAdded: () => void};

export default function ProductDetail({product, onAdd, onAdded}: Props) {
  const photos = galleries[product.id];
  const [index, setIndex] = useState(0);
  const [qty, setQty] = useState('1');
  const [added, setAdded] = useState(false);
  const [postcode, setPostcode] = useState('');
  const [quotedFor, setQuotedFor] = useState<string | null>(null);

  const submitAdd = (e: FormEvent) => {
    e.preventDefault();
    const n = Number(qty);
    if (!Number.isInteger(n) || n < 1 || n > 99) return;
    onAdd(product.id, n);
    setAdded(true);
    onAdded();
  };

  const submitShipping = (e: FormEvent) => {
    e.preventDefault();
    setQuotedFor(postcode.trim());
  };

  return (
    <section id="product-page" aria-label="Descripción del producto">
      <a className="back-products" href="#planes">‹ Volver a las BBbox</a>
      <div className="detail-grid">
        <div className="detail-photos">
          <div className="detail-image">
            <button type="button" className="detail-prev" aria-label="Foto anterior" onClick={() => setIndex(i => (i - 1 + photos.length) % photos.length)}>‹</button>
            <img id="detail-main" alt={product.name} src={photos[index]} />
            <button type="button" className="detail-next" aria-label="Foto siguiente" onClick={() => setIndex(i => (i + 1) % photos.length)}>›</button>
          </div>
          <p id="detail-position" aria-live="polite">{index + 1} / {photos.length} fotos</p>
        </div>
        <div className="detail-info">
          <p className="detail-kicker">BENEFICIO EXCLUSIVO CABAL</p>
          <h1>{product.name}</h1>
          <p>La nueva era del skincare coreano.</p>
          <del>{money(product.list)}</del>
          <strong className="detail-price">{money(product.total)}</strong>
          <p className="detail-term">Total por {monthLabel(product.months)} · Descuento Cabal incluido</p>
          <p className="detail-summary">
            {product.count} productos importados full size + 1 regalito sorpresa por mes, seleccionados según tu perfil de belleza.
          </p>
          <form id="add-to-cart" onSubmit={submitAdd}>
            <label htmlFor="detail-quantity">Cantidad</label>
            <input id="detail-quantity" type="number" min={1} max={99} step={1} value={qty} onChange={e => setQty(e.target.value)} required />
            <button className="button" type="submit">Agregar al carrito</button>
          </form>
          <p id="cart-added" role="status">{added ? 'Agregado a tu carrito.' : ''}</p>
          <form id="shipping-form" onSubmit={submitShipping}>
            <label htmlFor="shipping-postcode">Medios de envío</label>
            <div className="shipping-controls">
              <input
                id="shipping-postcode"
                placeholder="Tu código postal"
                autoComplete="postal-code"
                required
                pattern="([0-9]{4}|[A-Za-z][0-9]{4}[A-Za-z]{3})"
                aria-label="Tu código postal"
                value={postcode}
                onChange={e => setPostcode(e.target.value)}
              />
              <button type="submit" className="button outline">Calcular envío</button>
            </div>
          </form>
          <div id="shipping-result" role="status">
            {quotedFor !== null && (
              <>
                <p>La cotización automática todavía no está habilitada. Consultanos el costo de envío para tu código postal.</p>
                <a
                  className="shipping-quote"
                  target="_blank"
                  rel="noopener"
                  href={WHATSAPP + encodeURIComponent(`Hola, quiero cotizar el envío de ${product.name} al código postal ${quotedFor}.`)}
                >
                  Consultar envío
                </a>
              </>
            )}
          </div>
        </div>
      </div>
      {/* Texto estático propio (src/data/descriptions.ts); no contiene datos de usuarios. */}
      <section className="detail-description" aria-label="Descripción completa" dangerouslySetInnerHTML={{__html: descriptions[product.id]}} />
    </section>
  );
}
