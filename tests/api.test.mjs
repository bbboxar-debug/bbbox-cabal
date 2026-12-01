import test, {mock} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {getStore, stores, seed, peek} from './helpers/blobs-mock.mjs';

mock.module('@netlify/blobs', {namedExports: {getStore}});
const {default: handler} = await import('../netlify/functions/api.mjs');

const BASE = 'https://example.test';
const customer = {name: 'Prueba Sandbox', dni: '12345678', phone: '1155550000', email: 'prueba@example.test', street: 'Calle Falsa', number: '123', unit: '', city: 'CABA', province: 'Buenos Aires', postcode: '1000'};

function setup() {
  stores.clear();
  Object.assign(process.env, {SESSION_SECRET: 'unit-test-secret', ADMIN_PASSWORD: 'unit-admin-password'});
}
const adminCookie = () => {
  const expiry = String(Date.now() + 60000);
  return 'bbbox_admin=' + expiry + '.' + createHmac('sha256', process.env.SESSION_SECRET).update(expiry).digest('hex');
};
const call = (method, path, body, {admin = false} = {}) =>
  handler(new Request(BASE + path, {
    method,
    headers: {origin: BASE, 'content-type': 'application/json', ...(admin ? {cookie: adminCookie()} : {})},
    ...(body !== undefined ? {body: JSON.stringify(body)} : {})
  }));
const json = async r => ({status: r.status, body: await r.json()});

test('config: catalog with stable ids and prices', async () => {
  setup();
  const {status, body} = await json(await call('GET', '/api/config'));
  assert.equal(status, 200);
  assert.deepEqual(body.products.map(p => p.id), ['kluxury-1m', 'kluxury-3m', 'kdeluxe-3m', 'kdeluxe-1m']);
  assert.deepEqual(body.products.map(p => p.total), [220150, 594405, 390240, 146000]);
  assert.equal(body.products[0].legacyIndex, undefined);
});

test('config: reads prices saved in the old format (by position, without id)', async () => {
  setup();
  await seed('bbbox-settings', 'current', {revision: 3, banner: null, products: [
    {name: 'x', months: 1, list: 259000, discount: 15, extra: 0},
    {name: 'x', months: 3, list: 777000, discount: 15, extra: 10},
    {name: 'x', months: 3, list: 542000, discount: 20, extra: 10},
    {name: 'x', months: 1, list: 200000, discount: 20, extra: 0}
  ]});
  const {body} = await json(await call('GET', '/api/config'));
  const deluxe1 = body.products.find(p => p.id === 'kdeluxe-1m');
  assert.equal(deluxe1.list, 200000); assert.equal(deluxe1.total, 160000); assert.equal(body.revision, 3);
});

test('orders: created with stable product ids, server prices and initial history', async () => {
  setup();
  const {status, body} = await json(await call('POST', '/api/orders', {customer, items: [{productId: 'kdeluxe-1m', qty: 2}]}));
  assert.equal(status, 201); assert.equal(body.subtotal, 292000);
  const o = peek('bbbox-orders', body.id);
  assert.equal(o.schemaVersion, 2); assert.equal(o.status, 'pending'); assert.equal(o.payment, null);
  assert.deepEqual(o.items, [{productId: 'kdeluxe-1m', name: 'BBbox K-Deluxe 1 mes', months: 1, qty: 2, unitPrice: 146000}]);
  assert.deepEqual(o.statusHistory.map(h => [h.from, h.to, h.by]), [[null, 'pending', 'customer']]);
});

test('orders: old carts with numeric ids still work', async () => {
  setup();
  const {status, body} = await json(await call('POST', '/api/orders', {customer, items: [{id: 0, qty: 1}]}));
  assert.equal(status, 201);
  assert.equal(peek('bbbox-orders', body.id).items[0].productId, 'kluxury-1m');
});

test('orders: invalid or duplicated products are rejected', async () => {
  setup();
  for (const items of [[{productId: 'nope', qty: 1}], [{productId: 'kdeluxe-1m', qty: 1}, {id: 3, qty: 1}], [{productId: 'kdeluxe-1m', qty: 0}], []]) {
    const {status} = await json(await call('POST', '/api/orders', {customer, items}));
    assert.equal(status, 400, JSON.stringify(items));
  }
  assert.equal(stores.get('bbbox-orders')?.size ?? 0, 0);
});

test('orders list: private, and old orders come back in the new format', async () => {
  setup();
  await seed('bbbox-orders', 'a', {id: 'a', createdAt: '2026-11-30T10:00:00Z', status: 'pending', customer, items: [{id: 3, name: 'BBbox K-Deluxe 1 mes', qty: 1, unitPrice: 146000}], subtotal: 146000, sandboxPayment: {status: 'sandbox_rejected', paymentId: 16220259, createdAt: '2026-11-30T11:00:00Z'}});
  assert.equal((await call('GET', '/api/orders')).status, 401);
  const {status, body} = await json(await call('GET', '/api/orders', undefined, {admin: true}));
  assert.equal(status, 200);
  const o = body.orders[0];
  assert.equal(o.schemaVersion, 2); assert.equal(o.status, 'payment_rejected');
  assert.equal(o.items[0].productId, 'kdeluxe-1m');
  assert.deepEqual(o.payment, {environment: 'sandbox', status: 'rejected', paymentId: 16220259, operation: null, amount: null, at: '2026-11-30T11:00:00Z'});
  // leer no reescribe el registro guardado
  assert.equal(peek('bbbox-orders', 'a').schemaVersion, undefined);
});

test('order status changes from the panel follow the allowed transitions', async () => {
  setup();
  const {body: created} = await json(await call('POST', '/api/orders', {customer, items: [{productId: 'kluxury-1m', qty: 1}]}));
  const patch = (status, note, admin = true) => call('PATCH', '/api/orders/' + created.id, {status, note}, {admin});

  assert.equal((await patch('cancelled', 'x', false)).status, 401);
  assert.equal((await patch('shipped', 'x')).status, 409);              // pendiente → enviado: no
  assert.equal((await patch('paid', '')).status, 400);                  // pagado a mano requiere nota
  let r = await json(await patch('paid', 'Transferencia bancaria'));
  assert.equal(r.status, 200); assert.equal(r.body.order.status, 'paid');
  assert.equal(r.body.order.payment.environment, 'manual'); assert.equal(r.body.order.payment.status, 'approved');
  assert.ok(r.body.order.paidAt);
  assert.equal((await patch('cancelled', 'x')).status, 409);            // pagado → cancelado: no (requiere devolución)
  r = await json(await patch('shipped', 'Correo Argentino'));
  assert.equal(r.body.order.status, 'shipped');
  r = await json(await patch('delivered', ''));
  assert.equal(r.body.order.status, 'delivered');
  assert.deepEqual(peek('bbbox-orders', created.id).statusHistory.map(h => h.to), ['pending', 'paid', 'shipped', 'delivered']);
  assert.equal((await call('PATCH', '/api/orders/00000000-0000-4000-8000-000000000000', {status: 'cancelled', note: 'x'}, {admin: true})).status, 404);
});

test('a test (sandbox) payment can never be marked as shipped', async () => {
  setup();
  const id = '22222222-2222-4222-8222-222222222222';
  await seed('bbbox-orders', id, {schemaVersion: 2, id, createdAt: 'x', status: 'paid', statusHistory: [], customer, items: [], subtotal: 1, payment: {environment: 'sandbox', status: 'approved'}});
  assert.equal((await call('PATCH', '/api/orders/' + id, {status: 'shipped', note: 'x'}, {admin: true})).status, 409);
});

test('cancelling requires a reason and is final', async () => {
  setup();
  const {body: created} = await json(await call('POST', '/api/orders', {customer, items: [{productId: 'kluxury-3m', qty: 1}]}));
  const patch = (status, note) => call('PATCH', '/api/orders/' + created.id, {status, note}, {admin: true});
  assert.equal((await patch('cancelled', '')).status, 400);
  assert.equal((await patch('cancelled', 'Pedido de prueba')).status, 200);
  assert.equal((await patch('paid', 'x')).status, 409);
});

test('prices: saved by stable id, old panel format accepted, stale revision rejected', async () => {
  setup();
  const products = [
    {id: 'kluxury-1m', list: 259000, discount: 15, extra: 0},
    {id: 'kluxury-3m', list: 777000, discount: 15, extra: 10},
    {id: 'kdeluxe-3m', list: 542000, discount: 20, extra: 10},
    {id: 'kdeluxe-1m', list: 190000, discount: 20, extra: 0}
  ];
  let r = await json(await call('PUT', '/api/config', {products, banner: null, revision: 0}, {admin: true}));
  assert.equal(r.status, 200); assert.equal(r.body.revision, 1);
  assert.equal(peek('bbbox-settings', 'current').products[3].id, 'kdeluxe-1m');
  assert.equal(r.body.products.find(p => p.id === 'kdeluxe-1m').total, 152000);
  assert.equal((await call('PUT', '/api/config', {products, banner: null, revision: 0}, {admin: true})).status, 409);
  const legacy = products.map(({id, ...rest}) => rest);
  r = await json(await call('PUT', '/api/config', {products: legacy, banner: null, revision: 1}, {admin: true}));
  assert.equal(r.status, 200);
  const bad = products.map(p => (p.id === 'kdeluxe-1m' ? {...p, extra: 5} : p));
  assert.equal((await call('PUT', '/api/config', {products: bad, banner: null, revision: 2}, {admin: true})).status, 400);
});

test('login and private routes', async () => {
  setup();
  assert.equal((await call('POST', '/api/login', {password: 'nope'})).status, 401);
  const ok = await call('POST', '/api/login', {password: 'unit-admin-password'});
  assert.equal(ok.status, 200); assert.match(ok.headers.get('set-cookie'), /bbbox_admin=/);
  assert.equal((await handler(new Request(BASE + '/api/orders', {method: 'POST', headers: {origin: 'https://evil.test'}, body: '{}'}))).status, 403);
});
