import {useCallback, useEffect, useRef, useState} from 'react';
import '../styles/admin.css';
import AdminNav, {sectionFromHash, SECTIONS, type Section} from '../admin/AdminNav';
import BannerEditor from '../admin/BannerEditor';
import Login from '../admin/Login';
import OrderDetail from '../admin/OrderDetail';
import OrdersTable from '../admin/OrdersTable';
import ProductsEditor, {type SaveConfig} from '../admin/ProductsEditor';
import {isRealSale} from '../../shared/model.mjs';
import {api, ApiError, type Order, type SiteConfig} from '../lib/api';
import {money} from '../lib/money';

type Session = 'checking' | 'in' | 'out';

export default function Admin() {
  const [session, setSession] = useState<Session>('checking');
  const [loginNotice, setLoginNotice] = useState('');
  const [section, setSection] = useState<Section>(() => sectionFromHash(window.location.hash));
  const [orders, setOrders] = useState<Order[]>([]);
  const [status, setStatus] = useState('');
  const [selected, setSelected] = useState<Order | null>(null);
  const [config, setConfig] = useState<SiteConfig | null>(null);
  const [configError, setConfigError] = useState('');
  const configRef = useRef<SiteConfig | null>(null);
  configRef.current = config;
  const sessionRef = useRef<Session>(session);
  sessionRef.current = session;

  /** Si el servidor responde 401 con la sesión abierta, es que venció: se vuelve al login con aviso. */
  const expired = useCallback(() => {
    setSession('out');
    setOrders([]);
    setSelected(null);
    setLoginNotice('Tu sesión venció. Volvé a ingresar para seguir.');
  }, []);

  const loadOrders = useCallback(async () => {
    try {
      setStatus('Actualizando…');
      const d = await api<{orders: Order[]}>('orders');
      setOrders(d.orders);
      setSession('in');
      setStatus('');
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        if (sessionRef.current === 'in') expired();
        else setSession('out');
        setStatus('');
      } else {
        setSession(s => (s === 'checking' ? 'out' : s));
        setStatus(e instanceof Error ? e.message : 'No pudimos cargar los pedidos');
      }
    }
  }, [expired]);

  const loadConfig = useCallback(async () => {
    try {
      setConfig(await api<SiteConfig>('config'));
      setConfigError('');
    } catch (e) {
      setConfigError(e instanceof Error ? e.message : 'No pudimos cargar la configuración');
    }
  }, []);

  /** Guarda precios o banner sin pisar la otra parte de la configuración. */
  const saveConfig: SaveConfig = useCallback(
    async patch => {
      const current = configRef.current;
      if (!current) throw new Error('La configuración todavía no cargó.');
      try {
        const saved = await api<SiteConfig>('config', {
          method: 'PUT',
          body: JSON.stringify({
            products: patch.products ?? current.products,
            banner: 'banner' in patch ? patch.banner : current.banner,
            revision: current.revision
          })
        });
        setConfig(saved);
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) expired();
        if (e instanceof ApiError && e.status === 409) void loadConfig();
        throw e;
      }
    },
    [expired, loadConfig]
  );

  useEffect(() => {
    document.title = 'BBbox · Administración';
    void loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    if (session === 'in') void loadConfig();
  }, [session, loadConfig]);

  useEffect(() => {
    const onHash = () => setSection(sectionFromHash(window.location.hash));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const label = SECTIONS.find(s => s.id === section)?.label;
    document.title = session === 'in' && label ? `${label} · BBbox Administración` : 'BBbox · Administración';
  }, [section, session]);

  const go = (s: Section) => {
    setSection(s);
    history.replaceState(null, '', '#' + s);
  };

  const logout = async () => {
    try {
      await api('logout', {method: 'POST'});
    } finally {
      setSession('out');
      setOrders([]);
      setSelected(null);
      setConfig(null);
      setLoginNotice('Cerraste sesión.');
    }
  };

  const onLoggedIn = () => {
    setLoginNotice('');
    void loadOrders();
  };

  // Ventas reales: pagadas, enviadas o entregadas, sin contar pagos de prueba.
  const sales = orders.filter(isRealSale);
  const awaiting = orders.filter(o => o.status === 'pending' || o.status === 'payment_review');
  const toShip = orders.filter(o => o.status === 'paid' && isRealSale(o));
  const onChanged = (saved: Order) => {
    setOrders(list => list.map(o => (o.id === saved.id ? saved : o)));
    setSelected(saved);
  };

  return (
    <>
      <header className="admin-header">
        <div className="admin-brand">
          <strong>BBbox</strong>
          <span>ADMINISTRACIÓN · CABAL</span>
        </div>
        {session === 'in' && <AdminNav active={section} onChange={go} pendingCount={awaiting.length} />}
        {session === 'in' && <button id="logout" className="secondary" onClick={logout}>Salir</button>}
      </header>
      <main>
        {session === 'checking' && <p className="loading">Cargando…</p>}
        {session === 'out' && <Login onLoggedIn={onLoggedIn} notice={loginNotice} />}
        {session === 'in' && section === 'pedidos' && (
          <section id="dashboard">
            <h1>Pedidos</h1>
            <div className="metrics">
              <div className="metric"><small>Pedidos registrados</small><strong id="count">{orders.length}</strong></div>
              <div className="metric"><small>Pendientes de pago o en revisión</small><strong id="pending">{awaiting.length}</strong></div>
              <div className="metric"><small>Pagados para enviar</small><strong id="to-ship">{toShip.length}</strong></div>
              <div className="metric"><small>Ventas pagadas ({sales.length})</small><strong id="revenue">{money(sales.reduce((n, o) => n + o.subtotal, 0))}</strong></div>
            </div>
            <div className="notice">
              Un pedido pasa a pagado cuando Payway confirma el pago, o cuando lo marcás a mano indicando cómo se cobró. Los pagos de prueba (sandbox) no cuentan como ventas.
            </div>
            <OrdersTable orders={orders} status={status} onRefresh={loadOrders} onSelect={setSelected} />
          </section>
        )}
        {session === 'in' && section === 'productos' && (
          <>
            <h1>Productos</h1>
            <ProductsEditor config={config} error={configError} onSave={saveConfig} />
          </>
        )}
        {session === 'in' && section === 'banner' && (
          <>
            <h1>Banner</h1>
            <BannerEditor config={config} error={configError} onSave={saveConfig} />
          </>
        )}
      </main>
      <OrderDetail order={selected} onClose={() => setSelected(null)} onChanged={onChanged} />
    </>
  );
}
