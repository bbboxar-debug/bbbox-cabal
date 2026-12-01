import type {Order} from './api';

/** Neutraliza fórmulas de planilla (=, +, @, -) y escapa comillas, igual que el panel original. */
export const csvCell = (v: unknown) =>
  '"' + String(v ?? '').replace(/^[=+@\-\t\r]/, "'$&").replaceAll('"', '""') + '"';

const HEADER = ['Pedido', 'Fecha pedido', 'Fecha pago', 'Estado', 'Nombre', 'DNI', 'Teléfono', 'Email', 'Calle', 'Número', 'Piso/depto', 'Localidad', 'Provincia', 'CP', 'Compra', 'Subtotal ARS'];

export function ordersToCsv(orders: Order[]) {
  const rows = [
    HEADER,
    ...orders.map(o => [
      o.id, o.createdAt, o.paidAt, o.status, o.customer.name, o.customer.dni, o.customer.phone, o.customer.email,
      o.customer.street, o.customer.number, o.customer.unit, o.customer.city, o.customer.province, o.customer.postcode,
      o.items.map(x => x.name + ' x ' + x.qty).join(' | '), o.subtotal
    ])
  ];
  return '﻿' + rows.map(r => r.map(csvCell).join(';')).join('\r\n');
}
