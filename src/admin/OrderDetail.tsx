import {useEffect, useState} from 'react';
import {STATUS_LABELS, adminTransitions, isTestPayment} from '../../shared/model.mjs';
import Dialog from '../components/Dialog';
import {changeOrderStatus, type Order, type OrderStatus} from '../lib/api';
import {formatDate, money} from '../lib/money';
import {statusText} from './OrdersTable';

const PAYMENT_LABELS = {sandbox: 'Prueba (sandbox) · no es una venta', live: 'Payway', manual: 'Cobrado por otro medio'} as const;
const PAYMENT_STATUS = {approved: 'aprobado', rejected: 'rechazado', review: 'en revisión', request_error: 'error de solicitud'} as const;

/** Texto del botón para cada cambio que el equipo puede hacer. */
const ACTION_LABELS: Partial<Record<OrderStatus, string>> = {
  paid: 'Marcar como pagado',
  payment_rejected: 'Marcar pago rechazado',
  shipped: 'Marcar como enviado',
  delivered: 'Marcar como entregado',
  cancelled: 'Cancelar pedido'
};
/** Cambios que exigen una nota (el servidor también lo exige). */
const NEEDS_NOTE: OrderStatus[] = ['paid', 'cancelled'];

type Props = {order: Order | null; onClose: () => void; onChanged: (o: Order) => void};

export default function OrderDetail({order, onClose, onChanged}: Props) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    setNote('');
    setMessage('');
  }, [order?.id]);

  const apply = async (to: OrderStatus) => {
    if (!order) return;
    if (NEEDS_NOTE.includes(to) && !note.trim()) {
      setMessage(to === 'paid' ? 'Escribí cómo se cobró (por ejemplo, transferencia) antes de marcarlo como pagado.' : 'Escribí el motivo de la cancelación.');
      return;
    }
    setBusy(true);
    try {
      const {order: saved} = await changeOrderStatus(order.id, to, note.trim());
      onChanged(saved);
      setNote('');
      setMessage('Estado actualizado: ' + STATUS_LABELS[saved.status] + '.');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'No se pudo actualizar el pedido');
    } finally {
      setBusy(false);
    }
  };

  const c = order?.customer;
  const p = order?.payment;
  const fields: [string, string][] =
    order && c
      ? [
          ['Pedido', order.id],
          ['Estado', statusText(order)],
          ['Fecha del pedido', formatDate(order.createdAt)],
          ['Fecha de pago / venta', formatDate(order.paidAt)],
          ['Nombre', c.name],
          ['DNI', c.dni],
          ['Teléfono', c.phone],
          ['Email', c.email],
          ['Dirección', c.street + ' ' + c.number + (c.unit ? ', ' + c.unit : '')],
          ['Localidad', c.city],
          ['Provincia', c.province],
          ['Código postal', c.postcode],
          ['Pago', p ? `${PAYMENT_LABELS[p.environment]} · ${PAYMENT_STATUS[p.status]}` : 'Sin intento de pago'],
          ['Operación Payway', p?.paymentId ? String(p.paymentId) : '—'],
          ['Subtotal productos', money(order.subtotal)],
          ['Envío', order.shipping === null ? 'A cotizar' : money(order.shipping)],
          ...(order.retryOf ? ([['Reintento de', order.retryOf]] as [string, string][]) : [])
        ]
      : [];
  const actions = order ? adminTransitions(order) : [];

  return (
    <Dialog id="detail" open={!!order} onClose={onClose}>
      <button id="close" className="secondary" style={{float: 'right'}} onClick={onClose}>Cerrar</button>
      <h2>Detalle del pedido</h2>
      {order && isTestPayment(order) && (
        <p className="notice">Este pedido tiene un pago de prueba (sandbox). No es una venta real y no se puede despachar.</p>
      )}
      <dl id="fields">
        {fields.map(([k, v]) => (
          <div key={k} style={{display: 'contents'}}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <h2>Productos</h2>
      <div id="items">
        {order?.items.map((x, i) => (
          <p key={x.productId ?? i}>{x.name} · {x.qty} × {money(x.unitPrice)}</p>
        ))}
      </div>

      {actions.length > 0 && (
        <>
          <h2>Cambiar estado</h2>
          <label>
            Nota (obligatoria para marcar pagado o cancelar)
            <input id="status-note" value={note} maxLength={300} onChange={e => setNote(e.target.value)} placeholder="Ej.: transferencia recibida, despachado por Correo Argentino, pedido de prueba…" />
          </label>
          <div className="tools">
            {actions.map(to => (
              <button key={to} className={to === 'cancelled' ? 'secondary' : undefined} disabled={busy} onClick={() => apply(to)}>
                {ACTION_LABELS[to] ?? STATUS_LABELS[to]}
              </button>
            ))}
          </div>
        </>
      )}
      <p role="status" className={message.startsWith('Estado actualizado') ? undefined : 'error'}>{message}</p>

      {order && order.statusHistory.length > 0 && (
        <>
          <h2>Historial</h2>
          <ul id="history">
            {order.statusHistory.map((h, i) => (
              <li key={i}>
                {formatDate(h.at)} · {h.from ? STATUS_LABELS[h.from] + ' → ' : ''}{STATUS_LABELS[h.to]}
                {' · '}{h.by === 'customer' ? 'cliente' : h.by === 'payway' ? 'Payway' : h.by === 'admin' ? 'equipo' : h.by}
                {h.note ? ' · ' + h.note : ''}
              </li>
            ))}
          </ul>
        </>
      )}
    </Dialog>
  );
}
