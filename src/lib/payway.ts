/** Primeros 6 dígitos (BIN) del número de tarjeta, sin espacios. */
export const binFromCard = (card: string) => card.replace(/\s/g, '').slice(0, 6);

/**
 * El BIN que devuelve la tokenización debe coincidir con los primeros 6 dígitos de la tarjeta.
 * Si no coincide no se envía el pago.
 */
export function tokenBinMatches(cardBin: string, tokenBin: unknown) {
  const t = typeof tokenBin === 'string' || typeof tokenBin === 'number' ? String(tokenBin) : '';
  return /^[0-9]{6}$/.test(cardBin) && /^([0-9]{6}|[0-9]{8})$/.test(t) && t.slice(0, 6) === cardBin;
}

export type PaymentView = {
  status: string; paymentId?: string | null; httpStatus?: number | null; message?: string;
  diagnostic?: {fields?: {param?: string | null; code?: string | null}[]} | null;
};

/** Solo se puede preparar un nuevo pedido tras un error de validación del BIN sin operación de pago. */
export const canRetry = (p: PaymentView | null | undefined) =>
  !!p && p.status === 'request_error' && p.httpStatus === 400 && !p.paymentId &&
  !!p.diagnostic?.fields?.some(f => f.param === 'bin' && f.code === 'invalid_param');

export const SDK_URL = 'https://ventasonline.payway.com.ar/static/v2.6.4/decidir.js';

export function loadSdk(): Promise<void> {
  if (typeof (window as any).Decidir === 'function') return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SDK_URL;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('No cargó el SDK de Payway. Actualizá la página.'));
    document.head.append(s);
  });
}

export async function paywayCall<T = any>(action: string, body?: unknown): Promise<T> {
  const r = await fetch('/.netlify/functions/payway?action=' + action, {
    method: body ? 'POST' : 'GET',
    headers: {'Content-Type': 'application/json'},
    credentials: 'same-origin',
    ...(body ? {body: JSON.stringify(body)} : {})
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error || 'No se pudo completar la prueba');
  return data as T;
}
