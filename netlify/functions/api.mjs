import {getStore} from '@netlify/blobs';
import {createHmac, randomUUID, timingSafeEqual, createHash} from 'node:crypto';
import {
  SCHEMA_VERSION, CATALOG, catalogProduct, toProductId, pricedProducts,
  normalizeOrder, transition, adminTransitions, TransitionError, STATUS_LABELS
} from '../../shared/model.mjs';
import {updateJSON} from '../lib/store.mjs';

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------

/** Error cuyo mensaje se puede mostrar al usuario tal cual. */
class UserError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

const ordersStore = () => getStore({name: 'bbbox-orders', consistency: 'strong'});
const settingsStore = () => getStore({name: 'bbbox-settings', consistency: 'strong'});

const digest = s => createHash('sha256').update(String(s)).digest();
const equal = (a, b) => timingSafeEqual(digest(a), digest(b));
const sign = s => createHmac('sha256', process.env.SESSION_SECRET).update(s).digest('hex');

const reply = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra}
  });

function authorized(req) {
  const token = (req.headers.get('cookie') || '').split(';').map(x => x.trim()).find(x => x.startsWith('bbbox_admin='))?.slice(12);
  if (!token) return false;
  const [expiry, sig] = token.split('.');
  return Number(expiry) > Date.now() && !!sig && equal(sig, sign(expiry));
}

/** Límite de intentos por conexión. Si no hay IP, no limita. */
async function limited(req, group, max, period) {
  const ip = req.headers.get('x-nf-client-connection-ip');
  if (!ip) return false;
  const store = getStore({name: 'bbbox-rate', consistency: 'strong'});
  const slot = Math.floor(Date.now() / period);
  const key = group + '-' + createHash('sha256').update(ip + ':' + slot).digest('hex');
  const current = (await store.get(key, {type: 'json'})) || {count: 0};
  if (current.count >= max) return true;
  await store.setJSON(key, {count: current.count + 1});
  return false;
}

function field(obj, k, max = 150) {
  if (typeof obj[k] !== 'string') throw new UserError('Completá ' + k);
  const s = obj[k].trim();
  if (!s || s.length > max) throw new UserError('Revisá ' + k);
  return s;
}

async function readBody(req, maxLength) {
  if (req.headers.get('content-length') && Number(req.headers.get('content-length')) > maxLength) {
    throw new UserError('Solicitud demasiado grande', 413);
  }
  const raw = await req.text();
  if (raw.length > maxLength) throw new UserError('Solicitud demasiado grande', 413);
  try {
    return JSON.parse(raw);
  } catch {
    throw new UserError('Solicitud incompleta');
  }
}

// ---------------------------------------------------------------------------
// Configuración (precios y banner)
// ---------------------------------------------------------------------------

async function loadSettings() {
  return (await settingsStore().get('current', {type: 'json'})) || {products: [], banner: null, revision: 0};
}

const publicSettings = cfg => ({banner: cfg.banner ?? null, revision: cfg.revision ?? 0, updatedAt: cfg.updatedAt ?? null, products: pricedProducts(cfg.products)});

function validBanner(banner) {
  if (banner === null) return;
  if (typeof banner !== 'string' || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(banner)) {
    throw new UserError('Revisá la imagen: usá JPG, PNG o WebP');
  }
  const bytes = Buffer.from(banner.split(',')[1], 'base64');
  if (bytes.length > 2000000 || bytes.length < 16) throw new UserError('Revisá el tamaño de la imagen (máximo 2 MB)');
  const ok =
    (banner.startsWith('data:image/png;') && bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') ||
    (banner.startsWith('data:image/jpeg;') && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) ||
    (banner.startsWith('data:image/webp;') && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP');
  if (!ok) throw new UserError('Revisá el formato real de la imagen');
}

/** Precios enviados por el panel: uno por producto del catálogo, identificados por su id estable. */
function validPrices(input) {
  if (!Array.isArray(input) || input.length !== CATALOG.length) throw new UserError('Revisá los cuatro planes');
  const seen = new Set();
  return input.map((p, i) => {
    // Acepta el id estable; por compatibilidad, también la posición si el panel viejo no manda id.
    const id = toProductId(p?.id ?? i);
    const product = catalogProduct(id);
    if (!product || seen.has(id)) throw new UserError('Revisá los cuatro planes');
    seen.add(id);
    const okList = Number.isSafeInteger(p.list) && p.list >= 1 && p.list <= 100000000;
    const okDiscount = Number.isFinite(p.discount) && p.discount >= 0 && p.discount <= 90;
    const okExtra = Number.isFinite(p.extra) && p.extra >= 0 && p.extra <= 90 && (product.months !== 1 || p.extra === 0);
    if (!okList || !okDiscount || !okExtra) throw new UserError('Revisá precios y descuentos');
    return {id, list: p.list, discount: p.discount, extra: p.extra};
  });
}

// ---------------------------------------------------------------------------
// Pedidos
// ---------------------------------------------------------------------------

function validCustomer(c = {}) {
  const customer = {
    name: field(c, 'name'), dni: field(c, 'dni', 12), phone: field(c, 'phone', 30), email: field(c, 'email', 150),
    street: field(c, 'street'), number: field(c, 'number', 20), unit: typeof c.unit === 'string' ? c.unit.trim().slice(0, 60) : '',
    city: field(c, 'city', 100), province: field(c, 'province', 100), postcode: field(c, 'postcode', 12)
  };
  if (!/^\d{7,8}$/.test(customer.dni) || !/^\S+@\S+\.\S+$/.test(customer.email) || customer.phone.replace(/\D/g, '').length < 8) {
    throw new UserError('Revisá DNI, email y teléfono');
  }
  return customer;
}

/** Ítems del carrito: id estable del producto (o la posición vieja) y cantidad. Los precios salen del servidor. */
function validItems(items, prices) {
  if (!Array.isArray(items) || !items.length || items.length > CATALOG.length) throw new UserError('Carrito inválido');
  const seen = new Set();
  return items.map(x => {
    const productId = toProductId(x?.productId ?? x?.id);
    const product = prices.find(p => p.id === productId);
    if (!product || seen.has(productId) || !Number.isInteger(x.qty) || x.qty < 1 || x.qty > 99) {
      throw new UserError('Producto o cantidad inválidos');
    }
    seen.add(productId);
    return {productId, name: product.name, months: product.months, qty: x.qty, unitPrice: product.total};
  });
}

async function createOrder(req) {
  if (await limited(req, 'orders', 10, 3600000)) return reply({error: 'Demasiados pedidos desde esta conexión. Intentá más tarde.'}, 429);
  const data = await readBody(req, 16000);
  const customer = validCustomer(data.customer || {});
  const items = validItems(data.items, pricedProducts((await loadSettings()).products));
  const now = new Date().toISOString();
  const order = {
    schemaVersion: SCHEMA_VERSION,
    id: randomUUID(),
    createdAt: now,
    updatedAt: now,
    status: 'pending',
    statusHistory: [{from: null, to: 'pending', at: now, by: 'customer', note: null}],
    customer,
    items,
    subtotal: items.reduce((n, x) => n + x.qty * x.unitPrice, 0),
    shipping: null,
    currency: 'ARS',
    payment: null,
    paidAt: null,
    retryOf: null
  };
  await ordersStore().setJSON(order.id, order);
  return reply({id: order.id, status: order.status, subtotal: order.subtotal}, 201);
}

async function listOrders() {
  const db = ordersStore();
  const orders = [];
  for await (const page of db.list({paginate: true})) {
    const batch = await Promise.all(page.blobs.map(b => db.get(b.key, {type: 'json'})));
    orders.push(...batch.map(normalizeOrder).filter(Boolean));
  }
  orders.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return reply({orders});
}

/** Cambio de estado hecho a mano desde el panel (enviar, entregar, cancelar, confirmar un pago revisado). */
async function changeOrderStatus(req, id) {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new UserError('Pedido inválido');
  const data = await readBody(req, 2000);
  const to = data.status;
  const note = typeof data.note === 'string' ? data.note.trim().slice(0, 300) : '';
  if (!STATUS_LABELS[to]) throw new UserError('Estado inválido');
  if (to === 'paid' && !note) throw new UserError('Para marcar un pedido como pagado a mano, escribí cómo se cobró (por ejemplo, transferencia).');
  if (to === 'cancelled' && !note) throw new UserError('Escribí el motivo de la cancelación.');
  const saved = await updateJSON(ordersStore(), id, raw => {
    const order = normalizeOrder(raw);
    if (!adminTransitions(order).includes(to)) {
      throw new TransitionError(`No se puede pasar de "${STATUS_LABELS[order.status]}" a "${STATUS_LABELS[to]}" desde el panel.`);
    }
    const now = new Date().toISOString();
    // Pago confirmado a mano: si no había pago aprobado, queda registrado como cobro manual.
    const payment =
      to === 'paid' && order.payment?.status !== 'approved'
        ? {...(order.payment || {}), environment: order.payment?.environment === 'sandbox' ? 'sandbox' : order.payment?.environment || 'manual', status: 'approved', at: now, note}
        : undefined;
    return transition(order, to, {by: 'admin', note, at: now, payment});
  });
  if (!saved) return reply({error: 'Pedido no encontrado'}, 404);
  return reply({order: saved});
}

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------

export default async function handler(req) {
  try {
    const url = new URL(req.url);
    const parts = url.pathname.split('/').filter(Boolean);
    const action = parts.at(-1);
    const parent = parts.at(-2);
    if (req.method !== 'GET' && req.headers.get('origin') !== url.origin) return reply({error: 'Origen no autorizado'}, 403);

    // Público
    if (action === 'config' && req.method === 'GET') return reply(publicSettings(await loadSettings()));

    if (action === 'login' && req.method === 'POST') {
      if (!process.env.ADMIN_PASSWORD || !process.env.SESSION_SECRET) return reply({error: 'Falta configurar el acceso privado en Netlify.'}, 503);
      if (await limited(req, 'login', 8, 900000)) return reply({error: 'Demasiados intentos. Volvé a intentar en 15 minutos.'}, 429);
      const data = await readBody(req, 2000);
      if (!equal(data.password || '', process.env.ADMIN_PASSWORD)) return reply({error: 'Contraseña incorrecta'}, 401);
      const expiry = String(Date.now() + 8 * 3600000);
      return reply({ok: true}, 200, {'Set-Cookie': `bbbox_admin=${expiry}.${sign(expiry)}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=28800`});
    }

    if (action === 'logout' && req.method === 'POST') {
      return reply({ok: true}, 200, {'Set-Cookie': 'bbbox_admin=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0'});
    }

    if (action === 'orders' && req.method === 'POST') return await createOrder(req);

    // Privado (panel)
    if (!process.env.SESSION_SECRET || !authorized(req)) return reply({error: 'Ingresá al panel para continuar'}, 401);

    if (action === 'config' && req.method === 'PUT') {
      const input = await readBody(req, 3000000);
      const current = await loadSettings();
      if (input.revision !== (current.revision ?? 0)) return reply({error: 'Otra sesión actualizó la configuración. Recargá antes de guardar.'}, 409);
      const products = validPrices(input.products);
      validBanner(input.banner);
      const cfg = {schemaVersion: SCHEMA_VERSION, products, banner: input.banner, revision: (current.revision ?? 0) + 1, updatedAt: new Date().toISOString()};
      await settingsStore().setJSON('current', cfg);
      return reply(publicSettings(cfg));
    }

    if (action === 'orders' && req.method === 'GET') return await listOrders();

    if (parent === 'orders' && req.method === 'PATCH') return await changeOrderStatus(req, action);

    return reply({error: 'Ruta no disponible'}, 404);
  } catch (e) {
    if (e instanceof UserError) return reply({error: e.message}, e.status);
    if (e instanceof TransitionError) return reply({error: e.message}, 409);
    return reply({error: 'No pudimos completar la operación. Revisá la configuración del servicio.'}, 500);
  }
}
