// Tipos de shared/model.mjs para el frontend en TypeScript.

export declare const SCHEMA_VERSION: 2;

export type ProductId = 'kluxury-1m' | 'kluxury-3m' | 'kdeluxe-3m' | 'kdeluxe-1m';
export type Line = 'luxury' | 'deluxe';

export interface CatalogProduct {
  readonly id: ProductId;
  readonly legacyIndex: number;
  readonly line: Line;
  readonly lineName: string;
  readonly name: string;
  readonly months: 1 | 3;
  readonly count: number;
  readonly list: number;
  readonly discount: number;
  readonly extra: number;
}

export type PricedProduct = Omit<CatalogProduct, 'legacyIndex'> & {total: number};

export declare const CATALOG: readonly CatalogProduct[];
export declare const PRODUCT_IDS: ProductId[];
export declare function catalogProduct(id: string): CatalogProduct | null;
export declare function toProductId(value: unknown): ProductId | null;
export declare function finalPrice(list: number, discount: number, extra: number): number;
export declare function isSinglePayment(productId: string): boolean;
export declare function isPayableOrder(items: {productId: string}[]): boolean;
export declare function pricedProducts(saved: unknown): PricedProduct[];

export type OrderStatus = 'pending' | 'payment_review' | 'payment_rejected' | 'paid' | 'shipped' | 'delivered' | 'cancelled';

export declare const ORDER_STATUS: {
  readonly PENDING: 'pending';
  readonly PAYMENT_REVIEW: 'payment_review';
  readonly PAYMENT_REJECTED: 'payment_rejected';
  readonly PAID: 'paid';
  readonly SHIPPED: 'shipped';
  readonly DELIVERED: 'delivered';
  readonly CANCELLED: 'cancelled';
};
export declare const STATUS_LABELS: Readonly<Record<OrderStatus, string>>;

export interface Customer {
  name: string; dni: string; phone: string; email: string; street: string; number: string;
  unit: string; city: string; province: string; postcode: string;
}

export interface OrderItem {productId: ProductId | null; name: string; months: number | null; qty: number; unitPrice: number}

export interface Payment {
  environment: 'sandbox' | 'live' | 'manual';
  status: 'approved' | 'rejected' | 'review' | 'request_error';
  paymentId?: string | number | null;
  operation?: string | null;
  amount?: number | null;
  at?: string | null;
  note?: string | null;
}

export interface StatusChange {from: OrderStatus | null; to: OrderStatus; at: string; by: string; note: string | null}

export interface Order {
  schemaVersion: 2;
  id: string;
  createdAt: string;
  updatedAt: string;
  status: OrderStatus;
  statusHistory: StatusChange[];
  customer: Customer;
  items: OrderItem[];
  subtotal: number;
  shipping: number | null;
  currency: string;
  payment: Payment | null;
  paidAt: string | null;
  retryOf: string | null;
}

export declare function canTransition(from: OrderStatus, to: OrderStatus): boolean;
export declare function isTestPayment(order: Pick<Order, 'payment'>): boolean;
export declare function isRealSale(order: Pick<Order, 'status' | 'payment'>): boolean;
export declare function adminTransitions(order: Pick<Order, 'status' | 'payment'>): OrderStatus[];
export declare class TransitionError extends Error {}
export declare function transition(
  order: Order,
  to: OrderStatus,
  options?: {by?: string; note?: string | null; at?: string; payment?: Payment | null}
): Order;
export declare function normalizeOrder(o: unknown): Order | null;
