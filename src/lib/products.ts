import {money} from './money';

export type Product = {
  id: number;
  key: 'luxury' | 'deluxe';
  name: string;
  months: 1 | 3;
  count: number;
  list: number;
  discount: number;
  extra: number;
  total: number;
};

/** Mismo cálculo que `priced` en netlify/functions/api.mjs. El servidor es la fuente de verdad. */
export const finalPrice = (list: number, discount: number, extra: number) =>
  Math.round(list * (1 - discount / 100) * (1 - extra / 100));

const base = [
  {key: 'luxury', name: 'BBbox K-Luxury 1 mes', months: 1, count: 6, list: 259000, discount: 15, extra: 0},
  {key: 'luxury', name: 'BBbox K-Luxury 3 meses', months: 3, count: 6, list: 777000, discount: 15, extra: 10},
  {key: 'deluxe', name: 'BBbox K-Deluxe 3 meses', months: 3, count: 4, list: 542000, discount: 20, extra: 10},
  {key: 'deluxe', name: 'BBbox K-Deluxe 1 mes', months: 1, count: 4, list: 182500, discount: 20, extra: 0}
] as const;

/** Valores de respaldo si /api/config no responde. */
export const defaultProducts: Product[] = base.map((p, id) => ({
  ...p,
  id,
  total: finalPrice(p.list, p.discount, p.extra)
}));

/** Solo los planes de 1 mes se pueden pagar con pago único (regla de payway.mjs). */
export const PAYABLE_IDS = [0, 3];
export const isPayable = (ids: number[]) => ids.length > 0 && ids.every(id => PAYABLE_IDS.includes(id));

export const badgeText = (p: Pick<Product, 'discount' | 'extra'>) =>
  `${p.discount}% OFF${p.extra ? ` + ${p.extra}% adicional` : ''}`;

export const monthLabel = (months: number) => `${months} ${months === 1 ? 'mes' : 'meses'}`;

export const perMonthRegular = (p: Product) => money(p.list / p.months, 2);
