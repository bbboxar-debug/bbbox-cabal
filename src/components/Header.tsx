type Props = {cartCount: number; onOpenCart: () => void; banner: string | null; showBanner: boolean};

const BANNER_DEFAULT = '/assets/img-4e2655d9.jpg';

export default function Header({cartCount, onOpenCart, banner, showBanner}: Props) {
  return (
    <>
      <header>
        <a className="brand" href="https://www.bbbox.com.ar/">
          <img src="/assets/img-0b5e3439.webp" alt="BBbox Beauty Experience" />
        </a>
        <nav className="brand-navigation">
          <img src="/assets/img-3a972750.png" alt="BBbox Web · Contacto" className="brand-menu-art" />
          <a href="https://www.bbbox.com.ar/" className="menu-web" aria-label="BBbox Web"></a>
          <a href="https://www.bbbox.com.ar/contacto/" className="menu-contact" aria-label="Contacto"></a>
        </nav>
      </header>
      <div className="cart-toolbar">
        <button type="button" id="open-cart" aria-label="Ver carrito de compras" onClick={onOpenCart}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <path d="M5 8h14l1 13H4L5 8Z" />
            <path d="M8 9V6a4 4 0 0 1 8 0v3" />
          </svg>
          <span>Ver carrito</span>
          <span id="cart-count">{cartCount}</span>
        </button>
      </div>
      <div className="category-banner" hidden={!showBanner}>
        <img src={banner || BANNER_DEFAULT} alt="Beneficios exclusivos BBbox para clientes Cabal" />
      </div>
    </>
  );
}
