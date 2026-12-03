import {describe, expect, it} from 'vitest';
import type {Order} from './api';
import {csvCell, ordersToCsv} from './csv';

const order = (name: string, extra: Partial<Order> = {}): Order => ({
  schemaVersion: 2, id: 'abc', createdAt: '2026-11-30T10:00:00Z', updatedAt: '2026-11-30T10:00:00Z', paidAt: null,
  status: 'pending', statusHistory: [], subtotal: 146000, shipping: null, currency: 'ARS', payment: null, retryOf: null,
  items: [{productId: 'kdeluxe-1m', name: 'BBbox K-Deluxe 1 mes', months: 1, qty: 1, unitPrice: 146000}],
  customer: {name, dni: '12345678', phone: '1155550000', email: 'a@b.com', street: 'Calle', number: '1', unit: '', city: 'CABA', province: 'Buenos Aires', postcode: '1000'},
  ...extra
});

describe('exportación CSV', () => {
  it('neutraliza fórmulas de planilla y escapa comillas', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"');
    expect(csvCell('+54 11')).toBe('"\'+54 11"');
    expect(csvCell('-1')).toBe('"\'-1"');
    expect(csvCell(null)).toBe('""');
  });

  it('arma encabezado con BOM, separador ; y una fila por pedido', () => {
    const csv = ordersToCsv([order('Ana'), order('=cmd')]);
    const lines = csv.split('\r\n');
    expect(csv.startsWith('﻿"Pedido";"Fecha pedido"')).toBe(true);
    expect(lines).toHaveLength(3);
    expect(lines[2]).toContain('"\'=cmd"');
    expect(lines[1]).toContain('"BBbox K-Deluxe 1 mes x 1"');
  });

  it('muestra el estado con su nombre y marca los pagos de prueba', () => {
    const csv = ordersToCsv([order('Ana', {status: 'paid', payment: {environment: 'sandbox', status: 'approved'}})]);
    expect(csv).toContain('"Pagado";"Prueba (sandbox)"');
  });
});
