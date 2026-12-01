import type {Order, OrderStatus, PricedProduct} from '../../shared/model.mjs';

export type {Customer, Order, OrderItem, OrderStatus, Payment, StatusChange} from '../../shared/model.mjs';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

/** Llama a /api/* con la cookie de sesión. Lanza ApiError con el mensaje del servidor. */
export async function api<T = unknown>(path: string, options: RequestInit = {}): Promise<T> {
  const r = await fetch('/api/' + path, {
    ...options,
    headers: {'Content-Type': 'application/json'},
    credentials: 'same-origin'
  });
  let data: any;
  try {
    data = await r.json();
  } catch {
    throw new ApiError('Primero hay que publicar el proyecto completo y activar la base de datos en Netlify.', r.status);
  }
  if (!r.ok) throw new ApiError(data?.error || 'No pudimos cargar los datos', r.status);
  return data as T;
}

export type SiteConfig = {
  products: PricedProduct[];
  banner: string | null;
  revision: number;
};

/** Cambia el estado de un pedido desde el panel. El servidor valida que el cambio esté permitido. */
export const changeOrderStatus = (id: string, status: OrderStatus, note: string) =>
  api<{order: Order}>('orders/' + id, {method: 'PATCH', body: JSON.stringify({status, note})});
