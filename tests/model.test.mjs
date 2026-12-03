import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CATALOG, toProductId, pricedProducts, isPayableOrder, canTransition, transition, adminTransitions,
  normalizeOrder, isRealSale, TransitionError
} from '../shared/model.mjs';

test('catalog ids are unique, stable and map from the old positions', () => {
  assert.deepEqual(CATALOG.map(p => p.id), ['kluxury-1m', 'kluxury-3m', 'kdeluxe-3m', 'kdeluxe-1m']);
  assert.equal(new Set(CATALOG.map(p => p.id)).size, CATALOG.length);
  assert.deepEqual([0, 1, 2, 3].map(toProductId), ['kluxury-1m', 'kluxury-3m', 'kdeluxe-3m', 'kdeluxe-1m']);
  assert.equal(toProductId('kdeluxe-1m'), 'kdeluxe-1m');
  assert.equal(toProductId('3'), 'kdeluxe-1m');
  for (const bad of [4, -1, 'nope', null, undefined, 1.5, {}]) assert.equal(toProductId(bad), null);
});

test('prices: defaults, new format, old format and invalid values', () => {
  assert.deepEqual(pricedProducts(undefined).map(p => p.total), [220150, 594405, 390240, 146000]);
  assert.equal(pricedProducts([{id: 'kdeluxe-1m', list: 200000, discount: 20, extra: 0}])[3].total, 160000);
  assert.equal(pricedProducts([{}, {}, {}, {list: 200000, discount: 20, extra: 0}])[3].total, 160000);
  const p = pricedProducts([{id: 'kluxury-1m', list: -5, discount: 200, extra: 30}])[0];
  assert.deepEqual([p.list, p.discount, p.extra], [259000, 15, 0]);
});

test('only 1-month plans are payable in a single payment', () => {
  assert.equal(isPayableOrder([{productId: 'kluxury-1m'}, {productId: 'kdeluxe-1m'}]), true);
  assert.equal(isPayableOrder([{productId: 'kluxury-1m'}, {productId: 'kluxury-3m'}]), false);
  assert.equal(isPayableOrder([]), false);
});

test('state machine', () => {
  assert.equal(canTransition('pending', 'paid'), true);
  assert.equal(canTransition('paid', 'cancelled'), false);
  assert.equal(canTransition('delivered', 'pending'), false);
  const o = {status: 'pending', statusHistory: []};
  const paid = transition(o, 'paid', {by: 'payway', at: '2026-12-01T00:00:00Z'});
  assert.equal(paid.status, 'paid'); assert.equal(paid.paidAt, '2026-12-01T00:00:00Z');
  assert.deepEqual(paid.statusHistory, [{from: 'pending', to: 'paid', at: '2026-12-01T00:00:00Z', by: 'payway', note: null}]);
  assert.equal(o.status, 'pending'); // no muta el original
  assert.throws(() => transition(paid, 'pending'), TransitionError);
});

test('admin can only ship real sales', () => {
  assert.deepEqual(adminTransitions({status: 'paid', payment: {environment: 'live'}}), ['shipped']);
  assert.deepEqual(adminTransitions({status: 'paid', payment: {environment: 'manual'}}), ['shipped']);
  assert.deepEqual(adminTransitions({status: 'paid', payment: {environment: 'sandbox'}}), []);
  assert.equal(isRealSale({status: 'paid', payment: {environment: 'sandbox'}}), false);
  assert.equal(isRealSale({status: 'shipped', payment: {environment: 'live'}}), true);
});

test('old orders are normalized without losing data', () => {
  const old = {id: 'x', createdAt: '2026-11-30', status: 'pending', customer: {}, subtotal: 1, items: [{id: 1, name: 'BBbox K-Luxury 3 meses', qty: 1, unitPrice: 1}], sandboxRetryOf: 'y'};
  const n = normalizeOrder(old);
  assert.equal(n.schemaVersion, 2); assert.equal(n.status, 'pending'); assert.equal(n.payment, null); assert.equal(n.retryOf, 'y');
  assert.deepEqual(n.items[0], {productId: 'kluxury-3m', name: 'BBbox K-Luxury 3 meses', months: 3, qty: 1, unitPrice: 1});
  assert.equal(normalizeOrder({...old, sandboxPayment: {status: 'sandbox_approved'}}).status, 'paid');
  assert.equal(normalizeOrder({...old, sandboxPayment: {status: 'review'}}).status, 'payment_review');
  assert.equal(normalizeOrder({...old, sandboxPayment: {status: 'request_error'}}).status, 'pending');
  assert.equal(normalizeOrder({...old, status: 'paid'}).status, 'paid');
  const current = normalizeOrder(old);
  assert.equal(normalizeOrder(current), current);
  assert.equal(normalizeOrder(null), null);
});
