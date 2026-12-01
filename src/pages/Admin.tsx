import {useCallback, useEffect, useState} from 'react';
import '../styles/admin.css';
import Login from '../admin/Login';
import OrderDetail from '../admin/OrderDetail';
import OrdersTable from '../admin/OrdersTable';
import SettingsEditor from '../admin/SettingsEditor';
import {isRealSale} from '../../shared/model.mjs';
import {api, ApiError, type Order} from '../lib/api';
import {money} from '../lib/money';

export default function Admin() {
  const [loggedIn, setLoggedIn] = useState(false);
  const [orders, setOrders] = useState<Order[]>([]);
  const [status, setStatus] = useState('');
  const [selected, setSelected] = useState<Order | null>(null);

  const load = useCallback(async () => {
    try {
      setStatus('Actualizando…');
      const d = await api<{orders: Order[]}>('orders');
      setOrders(d.orders);
      setLoggedIn(true);
      setStatus('');
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        setLoggedIn(false);
        setOrders([]);
        setStatus('');
      } else {
        setStatus(e instanceof Error ? e.message : 'No pudimos cargar los datos');
      }
    }
  }, []);

  useEffect(() => {
    document.title = 'BBbox · Administración';
    void load();
  }, [load]);

  const logout = async () => {
    try {
      await api('logout', {method: 'POST'});
    } finally {
      setLoggedIn(false);
      setOrders([]);
      setSelected(null);
    }
  };

  // Ventas reales: pagadas, enviadas o entregadas, sin contar pagos de prueba.
  const sales = orders.filter(isRealSale);
  const awaiting = orders.filter(o => o.status === 'pending' || o.status === 'payment_review');
  const onChanged = (saved: Order) => {
    setOrders(list => list.map(o => (o.id === saved.id ? saved : o)));
    setSelected(saved);
  };

  return (
    <>
      <header>
        <div>
          <strong>BBbox</strong>
          <span>ADMINISTRACIÓN · CABAL</span>
        </div>
        <button id="logout" className="secondary" hidden={!loggedIn} onClick={logout}>Salir</button>
      </header>
      <main>
        {!loggedIn ? (
          <Login onLoggedIn={load} />
        ) : (
          <section id="dashboard">
            <h1>Pedidos y clientes</h1>
            <p>Todo lo que necesitás para acompañar cada experiencia BBbox.</p>
            <div className="notice">
              La fecha de pedido se registra al guardar la orden. Un pedido pasa a pagado cuando Payway confirma el pago, o cuando el equipo lo marca a mano indicando cómo se cobró. Los pagos de prueba (sandbox) no cuentan como ventas.
            </div>
            <SettingsEditor />
            <div className="metrics">
              <div className="metric"><small>Pedidos registrados</small><strong id="count">{orders.length}</strong></div>
              <div className="metric"><small>Pendientes de pago o en revisión</small><strong id="pending">{awaiting.length}</strong></div>
              <div className="metric"><small>Ventas pagadas ({sales.length})</small><strong id="revenue">{money(sales.reduce((n, o) => n + o.subtotal, 0))}</strong></div>
            </div>
            <OrdersTable orders={orders} status={status} onRefresh={load} onSelect={setSelected} />
          </section>
        )}
      </main>
      <OrderDetail order={selected} onClose={() => setSelected(null)} onChanged={onChanged} />
    </>
  );
}
