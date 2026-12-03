import {useMemo, useState} from 'react';
import {STATUS_LABELS, isTestPayment} from '../../shared/model.mjs';
import type {Order, OrderStatus} from '../lib/api';
import {ordersToCsv} from '../lib/csv';
import {formatDate, money} from '../lib/money';

type Props = {orders: Order[]; status: string; onRefresh: () => void; onSelect: (o: Order) => void};

export const statusText = (o: Order) => STATUS_LABELS[o.status] + (isTestPayment(o) && o.status === 'paid' ? ' (prueba)' : '');

export function filterOrders(orders: Order[], query: string, state: string) {
  const q = query.toLowerCase().trim();
  return orders.filter(
    o =>
      (!state || o.status === state) &&
      [o.id, o.customer.name, o.customer.dni, o.customer.email, o.customer.phone].some(v => String(v).toLowerCase().includes(q))
  );
}

function downloadCsv(orders: Order[]) {
  const url = URL.createObjectURL(new Blob([ordersToCsv(orders)], {type: 'text/csv;charset=utf-8'}));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'BBbox_pedidos.csv';
  a.click();
  URL.revokeObjectURL(url);
}

export default function OrdersTable({orders, status, onRefresh, onSelect}: Props) {
  const [query, setQuery] = useState('');
  const [state, setState] = useState('');
  const rows = useMemo(() => filterOrders(orders, query, state), [orders, query, state]);

  return (
    <div className="panel">
      <div className="tools">
        <input id="search" placeholder="Buscar por nombre, DNI, mail o pedido" aria-label="Buscar pedidos" value={query} onChange={e => setQuery(e.target.value)} />
        <select id="filter" aria-label="Estado" value={state} onChange={e => setState(e.target.value)}>
          <option value="">Todos los estados</option>
          {(Object.keys(STATUS_LABELS) as OrderStatus[]).map(s => (
            <option key={s} value={s}>{STATUS_LABELS[s]}</option>
          ))}
        </select>
        <button id="refresh" className="secondary" onClick={onRefresh}>Actualizar</button>
        <button id="export" onClick={() => downloadCsv(rows)}>Exportar CSV</button>
      </div>
      <p id="status" role="status">{status}</p>
      <div className="scroll">
        <table>
          <thead>
            <tr><th>FECHA DEL PEDIDO</th><th>COMPRADOR</th><th>COMPRA</th><th>IMPORTE</th><th>ESTADO</th><th></th></tr>
          </thead>
          <tbody id="rows">
            {rows.map(o => (
              <tr key={o.id}>
                <td>{formatDate(o.createdAt)}</td>
                <td>{o.customer.name}</td>
                <td>{o.items.map(x => x.name + ' × ' + x.qty).join(' · ')}</td>
                <td>{money(o.subtotal)}</td>
                <td><span className={'pill status-' + o.status}>{statusText(o)}</span></td>
                <td><button className="secondary" onClick={() => onSelect(o)}>Ver detalle</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length === 0 && <div className="empty" id="empty">Todavía no hay pedidos para mostrar.</div>}
    </div>
  );
}
