import {CATALOG, catalogProduct, finalPrice, isSinglePayment, pricedProducts, type PricedProduct, type ProductId} from '../../shared/model.mjs';
import {money} from './money';

export type Product = PricedProduct;
export type {ProductId};
export {CATALOG, catalogProduct, finalPrice};

/** Precios de respaldo (los del catálogo) si /api/config no responde. Los vigentes vienen del servidor. */
export const defaultProducts: Product[] = pricedProducts(undefined);

/** Solo los planes de 1 mes se pueden pagar con pago único (misma regla que el servidor). */
export const isPayable = (ids: string[]) => ids.length > 0 && ids.every(isSinglePayment);

export const badgeText = (p: Pick<Product, 'discount' | 'extra'>) =>
  `${p.discount}% OFF${p.extra ? ` + ${p.extra}% adicional` : ''}`;

export const monthLabel = (months: number) => `${months} ${months === 1 ? 'mes' : 'meses'}`;

export const perMonthRegular = (p: Product) => money(p.list / p.months, 2);
