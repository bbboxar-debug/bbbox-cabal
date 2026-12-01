import {useEffect, useRef, useState} from 'react';
import galleries from '../data/galleries';
import {money} from '../lib/money';
import {badgeText, perMonthRegular, type Product} from '../lib/products';

const goTo = (id: number) => {
  window.location.hash = 'producto-' + id;
};

/** Imagen de la tarjeta: al pasar el mouse rota por las fotos del plan (si el usuario no pidió menos movimiento). */
function CardImage({product}: {product: Product}) {
  const photos = galleries[product.id];
  const [index, setIndex] = useState(0);
  const timer = useRef<number | null>(null);
  const stop = () => {
    if (timer.current !== null) {
      clearInterval(timer.current);
      timer.current = null;
    }
    setIndex(0);
  };
  useEffect(() => () => {
    if (timer.current !== null) clearInterval(timer.current);
  }, []);
  const start = () => {
    if (!matchMedia('(hover:hover)').matches || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
    setIndex(1);
    timer.current = window.setInterval(() => setIndex(i => (i + 1) % photos.length), 1400);
  };
  return (
    <div
      className="cardimage"
      data-gallery={product.id}
      role="button"
      tabIndex={0}
      aria-label={`Ver producto ${product.name} | La Nueva era: Skincare Coreano`}
      onClick={() => goTo(product.id)}
      onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          goTo(product.id);
        }
      }}
      onMouseEnter={start}
      onMouseLeave={stop}
      onBlur={stop}
    >
      <img src={photos[index]} alt={`Ejemplo BBbox ${product.key === 'luxury' ? 'K-Luxury' : 'K-Deluxe'}`} loading="lazy" />
      <span className="badge">{badgeText(product)}</span>
    </div>
  );
}

export default function PlanCard({product}: {product: Product}) {
  const line = product.key === 'luxury' ? 'K-Luxury' : 'K-Deluxe';
  const quarterly = product.months === 3;
  return (
    <article className="card">
      <CardImage product={product} />
      <div className="cardbody">
        <h3>
          <a href={'#producto-' + product.id}>
            <span className="collection-name">
              <span className="card-brand-prefix">BBbox</span> {line}
            </span>
            <span className="collection-term">{product.months === 1 ? '1 mes' : '3 meses'}</span>
          </a>
        </h3>
        <p className="beauty-count">
          <strong>{product.count}</strong>
          <span>
            PRODUCTOS FULL SIZE <i>+ regalito</i>
          </span>
        </p>
        <div className="cabal-price-block">
          <div className="regular-price">
            <span>{quarterly ? 'Precio regular / mes' : 'Precio regular'}</span> <del>{perMonthRegular(product)}</del>
          </div>
          <div className="cabal-benefit-label">
            <span></span> BENEFICIO CABAL <span></span>
          </div>
          <strong className="price">
            {money(product.total / product.months)}
            {quarterly && <span className="monthly-unit"> / mes</span>}
          </strong>
          {quarterly ? (
            <div className="quarter-total">
              <span>Total 3 meses</span> <del>{money(product.list)}</del> <strong>{money(product.total)}</strong>
            </div>
          ) : (
            <div className="quarter-total single-saving">Tu momento de cuidarte, con Cabal</div>
          )}
        </div>
        <button className="button" data-plan={product.key} data-duration={product.months} onClick={() => goTo(product.id)}>
          <span>Agregar al carrito</span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <path d="M5 8h14l1 13H4L5 8Z" />
            <path d="M8 9V6a4 4 0 0 1 8 0v3" />
          </svg>
        </button>
        <small>{quarterly ? 'Suscripción de 3 meses' : 'Total por 1 mes'}</small>
      </div>
    </article>
  );
}
