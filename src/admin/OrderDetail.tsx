import Dialog from '../components/Dialog';
import type {Order} from '../lib/api';
import {formatDate, money} from '../lib/money';

export default function OrderDetail({order, onClose}: {order: Order | null; onClose: () => void}) {
  const c = order?.customer;
  const fields: [string, string][] =
    order && c
      ? [
          ['Pedido', order.id],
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
          ['Estado', order.status === 'paid' ? 'Pagado' : 'Pendiente de pago'],
          ['Prueba Payway', order.sandboxPayment ? order.sandboxPayment.status : 'Sin prueba'],
          ['ID pago de prueba', order.sandboxPayment?.paymentId || '—'],
          ['Subtotal productos', money(order.subtotal)],
          ['Envío', order.shipping === null ? 'A cotizar' : money(order.shipping)]
        ]
      : [];
  return (
    <Dialog id="detail" open={!!order} onClose={onClose}>
      <button id="close" className="secondary" style={{float: 'right'}} onClick={onClose}>Cerrar</button>
      <h2>Detalle del pedido</h2>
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
        {order?.items.map(x => (
          <p key={x.id}>{x.name} · {x.qty} × {money(x.unitPrice)}</p>
        ))}
      </div>
    </Dialog>
  );
}
