// Modelo de datos compartido entre el frontend (src/) y las funciones de Netlify (netlify/functions/).
// Sin dependencias: se importa tal cual desde los dos lados.

export const SCHEMA_VERSION = 2;

// ---------------------------------------------------------------------------
// Catálogo
// ---------------------------------------------------------------------------

/**
 * Productos. El `id` es estable y es lo que se guarda en carritos y pedidos:
 * nunca cambiar ni reutilizar un id existente. Para un producto nuevo, agregar uno nuevo.
 * `legacyIndex` es la posición que usaban los datos anteriores (carritos, pedidos y precios guardados).
 * El orden del array es el orden en que se muestran en la tienda.
 */
export const CATALOG = Object.freeze(
  [
    {id: 'kluxury-1m', legacyIndex: 0, line: 'luxury', lineName: 'K-Luxury', name: 'BBbox K-Luxury 1 mes', months: 1, count: 6, list: 259000, discount: 15, extra: 0},
    {id: 'kluxury-3m', legacyIndex: 1, line: 'luxury', lineName: 'K-Luxury', name: 'BBbox K-Luxury 3 meses', months: 3, count: 6, list: 777000, discount: 15, extra: 10},
    {id: 'kdeluxe-3m', legacyIndex: 2, line: 'deluxe', lineName: 'K-Deluxe', name: 'BBbox K-Deluxe 3 meses', months: 3, count: 4, list: 542000, discount: 20, extra: 10},
    {id: 'kdeluxe-1m', legacyIndex: 3, line: 'deluxe', lineName: 'K-Deluxe', name: 'BBbox K-Deluxe 1 mes', months: 1, count: 4, list: 182500, discount: 20, extra: 0}
  ].map(p => Object.freeze(p))
);

export const PRODUCT_IDS = CATALOG.map(p => p.id);
const byId = new Map(CATALOG.map(p => [p.id, p]));
export const catalogProduct = id => byId.get(id) || null;

/** Acepta el id estable o el número de posición de los datos viejos. Devuelve el id estable o null. */
export function toProductId(value) {
  if (typeof value === 'string' && byId.has(value)) return value;
  if (Number.isInteger(value)) return CATALOG.find(p => p.legacyIndex === value)?.id ?? null;
  if (typeof value === 'string' && /^\d$/.test(value)) return toProductId(Number(value));
  return null;
}

export const finalPrice = (list, discount, extra) => Math.round(list * (1 - discount / 100) * (1 - extra / 100));

/** Solo los planes de 1 mes se cobran en un pago único. Los de 3 meses requieren débito automático. */
export const isSinglePayment = productId => catalogProduct(productId)?.months === 1;
export const isPayableOrder = items =>
  Array.isArray(items) && items.length > 0 && items.every(x => isSinglePayment(x.productId));

const validNumber = (v, min, max) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;

/**
 * Precios vigentes: el catálogo con lo que se editó en el panel.
 * Acepta el formato nuevo (`[{id, list, discount, extra}]`) y el viejo (array por posición, sin id).
 */
export function pricedProducts(saved) {
  const rows = Array.isArray(saved) ? saved : [];
  return CATALOG.map(p => {
    const s =
      rows.find(r => r && typeof r.id === 'string' && r.id === p.id) ||
      (rows[p.legacyIndex] && typeof rows[p.legacyIndex].id !== 'string' ? rows[p.legacyIndex] : null) ||
      {};
    const list = Number.isSafeInteger(s.list) && s.list >= 1 ? s.list : p.list;
    const discount = validNumber(s.discount, 0, 90) ? s.discount : p.discount;
    const extra = p.months === 1 ? 0 : validNumber(s.extra, 0, 90) ? s.extra : p.extra;
    const {legacyIndex, ...rest} = p;
    return {...rest, list, discount, extra, total: finalPrice(list, discount, extra)};
  });
}

// ---------------------------------------------------------------------------
// Estados del pedido
// ---------------------------------------------------------------------------

export const ORDER_STATUS = Object.freeze({
  PENDING: 'pending',
  PAYMENT_REVIEW: 'payment_review',
  PAYMENT_REJECTED: 'payment_rejected',
  PAID: 'paid',
  SHIPPED: 'shipped',
  DELIVERED: 'delivered',
  CANCELLED: 'cancelled'
});

export const STATUS_LABELS = Object.freeze({
  pending: 'Pendiente de pago',
  payment_review: 'Pago en revisión',
  payment_rejected: 'Pago rechazado',
  paid: 'Pagado',
  shipped: 'Enviado',
  delivered: 'Entregado',
  cancelled: 'Cancelado'
});

/** Transiciones posibles. Todo lo que no está acá está prohibido. */
const TRANSITIONS = Object.freeze({
  pending: ['payment_review', 'payment_rejected', 'paid', 'cancelled'],
  payment_review: ['paid', 'payment_rejected', 'cancelled'],
  payment_rejected: ['cancelled'],
  paid: ['shipped'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: []
});

export const canTransition = (from, to) => (TRANSITIONS[from] || []).includes(to);

/** Un pago de prueba (sandbox) no es una venta: no cuenta como ingreso y no se despacha. */
export const isTestPayment = order => order?.payment?.environment === 'sandbox';
export const isRealSale = order => ['paid', 'shipped', 'delivered'].includes(order?.status) && !isTestPayment(order);

/** Cambios que el equipo puede hacer a mano desde el panel. Los resultados de Payway los aplica solo el cobro. */
export function adminTransitions(order) {
  switch (order?.status) {
    case 'pending':
      return ['paid', 'cancelled']; // "pagado" a mano: cobrado por otro medio (transferencia, link, etc.)
    case 'payment_review':
      return ['paid', 'payment_rejected', 'cancelled']; // tras revisar la operación en el portal de Payway
    case 'payment_rejected':
      return ['cancelled'];
    case 'paid':
      return isTestPayment(order) ? [] : ['shipped'];
    case 'shipped':
      return ['delivered'];
    default:
      return [];
  }
}

export class TransitionError extends Error {}

/** Devuelve una copia del pedido en el nuevo estado, con el cambio agregado al historial. No modifica el original. */
export function transition(order, to, {by = 'system', note = null, at = new Date().toISOString(), payment} = {}) {
  if (!canTransition(order.status, to)) {
    throw new TransitionError(
      `No se puede pasar de "${STATUS_LABELS[order.status] || order.status}" a "${STATUS_LABELS[to] || to}".`
    );
  }
  const next = {
    ...order,
    status: to,
    updatedAt: at,
    statusHistory: [...(order.statusHistory || []), {from: order.status, to, at, by, note: note || null}]
  };
  if (payment !== undefined) next.payment = payment;
  if (to === 'paid') next.paidAt = at;
  return next;
}

// ---------------------------------------------------------------------------
// Pedidos: compatibilidad con los datos anteriores
// ---------------------------------------------------------------------------

const GATEWAY_TO_PAYMENT = {sandbox_approved: 'approved', sandbox_rejected: 'rejected', request_error: 'request_error', review: 'review', processing: 'review'};

/**
 * Lleva un pedido guardado (de cualquier versión) al formato actual. No escribe nada: es solo lectura.
 * Los pedidos viejos tenían `items[].id` numérico, `sandboxPayment` y solo los estados pending/paid.
 */
export function normalizeOrder(o) {
  if (!o || typeof o !== 'object') return null;
  if (o.schemaVersion === SCHEMA_VERSION) return o;
  const items = (Array.isArray(o.items) ? o.items : []).map(x => {
    const productId = toProductId(x.productId ?? x.id);
    const p = catalogProduct(productId);
    return {productId, name: x.name || p?.name || 'Producto desconocido', months: p?.months ?? null, qty: x.qty, unitPrice: x.unitPrice};
  });
  const sp = o.sandboxPayment;
  const payment =
    o.payment ??
    (sp && GATEWAY_TO_PAYMENT[sp.status]
      ? {environment: 'sandbox', status: GATEWAY_TO_PAYMENT[sp.status], paymentId: sp.paymentId ?? null, operation: sp.operation ?? null, amount: sp.amount ?? null, at: sp.createdAt ?? null}
      : null);
  let status = o.status === 'paid' ? 'paid' : 'pending';
  if (status === 'pending' && payment) {
    status = {approved: 'paid', rejected: 'payment_rejected', review: 'payment_review'}[payment.status] || 'pending';
  }
  return {
    schemaVersion: SCHEMA_VERSION,
    id: o.id,
    createdAt: o.createdAt,
    updatedAt: o.updatedAt || o.createdAt,
    status,
    statusHistory: Array.isArray(o.statusHistory) ? o.statusHistory : [],
    customer: o.customer,
    items,
    subtotal: o.subtotal,
    shipping: o.shipping ?? null,
    currency: o.currency || 'ARS',
    payment,
    paidAt: o.paidAt ?? (status === 'paid' ? payment?.at ?? null : null),
    retryOf: o.retryOf ?? o.sandboxRetryOf ?? null
  };
}
