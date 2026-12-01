import {useCallback, useEffect, useState} from 'react';
import '../styles/global.css';
import CartDialog from '../components/CartDialog';
import CustomerDialog from '../components/CustomerDialog';
import Footer from '../components/Footer';
import Header from '../components/Header';
import PlanCard from '../components/PlanCard';
import ProductDetail from '../components/ProductDetail';
import {api, type SiteConfig} from '../lib/api';
import {cartCount, useCart} from '../lib/cart';
import {defaultProducts, finalPrice, type Product} from '../lib/products';

const TITLE = 'BBbox × Cabal';

/** Ficha de producto en el hash: #producto-0 … #producto-3. */
function productIdFromHash(hash: string, max: number) {
  const m = hash.match(/^#producto-(\d)$/);
  const id = m ? Number(m[1]) : -1;
  return id >= 0 && id < max ? id : -1;
}

function useHash() {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const on = () => setHash(window.location.hash);
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return hash;
}

export default function Landing() {
  const [products, setProducts] = useState<Product[]>(defaultProducts);
  const [banner, setBanner] = useState<string | null>(null);
  const {cart, add, remove} = useCart();
  const [cartOpen, setCartOpen] = useState(false);
  const [customerOpen, setCustomerOpen] = useState(false);
  const hash = useHash();
  const productId = productIdFromHash(hash, products.length);
  const product = productId >= 0 ? products[productId] : null;

  /** Los precios finales vienen del servidor; los valores locales solo son respaldo. */
  const refreshConfig = useCallback(async () => {
    const cfg = await api<SiteConfig>('config', {cache: 'no-store'});
    setProducts(prev => prev.map((p, id) => {
      const s = cfg.products[id];
      return s ? {...p, list: s.list, discount: s.discount, extra: s.extra, total: s.total ?? finalPrice(s.list, s.discount, s.extra)} : p;
    }));
    setBanner(cfg.banner);
  }, []);

  useEffect(() => {
    refreshConfig().catch(() => {
      /* sin conexión con el servidor: se muestran los precios de respaldo */
    });
  }, [refreshConfig]);

  useEffect(() => {
    document.title = product ? `${product.name} | ${TITLE}` : TITLE;
    if (product) window.scrollTo({top: 0, behavior: 'instant'});
    else if (hash === '#planes') document.getElementById('planes')?.scrollIntoView();
  }, [product, hash]);

  return (
    <>
      <Header cartCount={cartCount(cart)} onOpenCart={() => setCartOpen(true)} banner={banner} showBanner={!product} />
      {product ? (
        <ProductDetail key={product.id} product={product} onAdd={add} onAdded={() => setCartOpen(true)} />
      ) : (
        <main>
          <section className="intro">
            <img
              className="approved-alliance"
              src="/assets/img-fa76f6ed.png"
              alt="El amor empieza por vos. Nos unimos a Cabal para acercarte más oportunidades de cuidarte y priorizarte. Tu momento de autocuidado. El lujo de priorizarte."
            />
          </section>
          <section className="catalog" id="planes">
            <div className="cards" id="cards">
              {products.map(p => (
                <PlanCard key={p.id} product={p} />
              ))}
            </div>
            <p className="termsnote beauty-personalization">
              <strong>Tu belleza es única. Tu BBbox también.</strong>
              Al recibir tu orden de compra, te enviaremos por WhatsApp nuestro Formulario de Belleza. Tus necesidades, gustos y preferencias nos inspirarán a crear una BBbox única, pensada para vos.
            </p>
          </section>
          <section className="store glamour-store" aria-label="Beneficio Cabal en toda la tienda">
            <div className="store-discount" aria-hidden="true">
              <span>10<sup>%</sup></span>
              <small>DE DESCUENTO</small>
            </div>
            <div className="store-message">
              <span className="store-kicker">UN BENEFICIO PARA SEGUIR ELIGIÉNDOTE</span>
              <h2>Disfrutá del <em>10% de descuento</em><br />en toda la tienda</h2>
              <p>Con tu cupón exclusivo <strong>Cabal.</strong></p>
            </div>
            <a className="button outline" href="https://www.bbbox.com.ar/" target="_blank" rel="noopener">
              <span>Ir a la tienda BBbox</span>
              <span aria-hidden="true">↗</span>
            </a>
          </section>
        </main>
      )}
      <Footer />
      <CartDialog
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        products={products}
        onRemove={remove}
        onCheckout={() => {
          setCartOpen(false);
          setCustomerOpen(true);
        }}
      />
      <CustomerDialog open={customerOpen} onClose={() => setCustomerOpen(false)} cart={cart} refreshConfig={refreshConfig} />
    </>
  );
}
