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

export type Customer = {
  name: string; dni: string; phone: string; email: string; street: string; number: string;
  unit: string; city: string; province: string; postcode: string;
};

export type SandboxPayment = {status: string; paymentId?: string | null};

export type Order = {
  id: string; createdAt: string; paidAt: string | null; status: 'pending' | 'paid';
  customer: Customer; items: {id: number; name: string; qty: number; unitPrice: number}[];
  subtotal: number; shipping: number | null; currency: string; sandboxPayment?: SandboxPayment;
};

export type SiteConfig = {
  products: {id: number; name: string; months: number; list: number; discount: number; extra: number; total: number}[];
  banner: string | null;
  revision: number;
};
