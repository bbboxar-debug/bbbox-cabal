import {useEffect, useMemo, useState, type FormEvent} from 'react';
import galleries from '../data/galleries';
import type {SiteConfig} from '../lib/api';
import {money} from '../lib/money';
import {finalPrice, type ProductId} from '../lib/products';

type Row = {list: string; discount: string; extra: string};
export type SaveConfig = (patch: {products?: SiteConfig['products']; banner?: string | null}) => Promise<void>;

type Props = {config: SiteConfig | null; error: string; onSave: SaveConfig};

const toRows = (cfg: SiteConfig) =>
  Object.fromEntries(cfg.products.map(p => [p.id, {list: String(p.list), discount: String(p.discount), extra: String(p.extra)}])) as Record<ProductId, Row>;

export default function ProductsEditor({config, error, onSave}: Props) {
  const [rows, setRows] = useState<Record<string, Row>>({});
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (config) setRows(toRows(config));
  }, [config]);

  const dirty = useMemo(
    () => !!config && config.products.some(p => {
      const r = rows[p.id];
      return r && (Number(r.list) !== p.list || Number(r.discount) !== p.discount || Number(r.extra) !== p.extra);
    }),
    [config, rows]
  );

  const setCell = (id: string, key: keyof Row, value: string) => {
    setRows(rs => ({...rs, [id]: {...rs[id], [key]: value}}));
    setStatus('');
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!config) return;
    setBusy(true);
    try {
      const products = config.products.map(p => ({...p, list: Number(rows[p.id].list), discount: Number(rows[p.id].discount), extra: Number(rows[p.id].extra)}));
      await onSave({products});
      setStatus('Precios guardados. La tienda los muestra al abrirla o actualizarla. Los pedidos anteriores conservan su importe.');
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'No se pudieron guardar los precios');
    } finally {
      setBusy(false);
    }
  };

  if (!config) return <section className="panel"><p>{error || 'Cargando productos…'}</p></section>;

  return (
    <section className="panel" aria-labelledby="products-title">
      <h2 id="products-title">Productos y precios</h2>
      <p>Modificá el precio de lista y los descuentos. El precio final se calcula solo y se usa en la tienda y en los pedidos nuevos.</p>
      <form id="settings-form" onSubmit={save}>
        <div className="scroll">
          <table>
            <thead>
              <tr><th></th><th>PLAN</th><th>LISTA ARS</th><th>CABAL %</th><th>ADICIONAL %</th><th>FINAL ARS</th></tr>
            </thead>
            <tbody id="price-editors">
              {config.products.map(p => {
                const r = rows[p.id];
                if (!r) return null;
                const total = finalPrice(Number(r.list), Number(r.discount), Number(r.extra));
                return (
                  <tr key={p.id}>
                    <td><img className="thumb" src={galleries[p.id][0]} alt="" loading="lazy" /></td>
                    <td>
                      <strong className="plan-name">{p.name}</strong>
                      <small className="plan-meta">{p.count} productos · {p.months === 1 ? 'pago único' : 'suscripción de 3 meses'}</small>
                    </td>
                    <td><input aria-label={'Precio de lista ' + p.name} type="number" required min={1} max={100000000} step={1} style={{width: 135}} value={r.list} onChange={e => setCell(p.id, 'list', e.target.value)} /></td>
                    <td><input aria-label={'Descuento Cabal ' + p.name} type="number" required min={0} max={90} step={0.1} style={{width: 85}} value={r.discount} onChange={e => setCell(p.id, 'discount', e.target.value)} /></td>
                    <td><input aria-label={'Descuento adicional ' + p.name} type="number" required min={0} max={90} step={0.1} style={{width: 85}} disabled={p.months === 1} title={p.months === 1 ? 'Solo aplica a los planes de 3 meses' : undefined} value={r.extra} onChange={e => setCell(p.id, 'extra', e.target.value)} /></td>
                    <td className="calculated">
                      {money(total)}
                      {p.months === 3 && <small className="plan-meta">{money(total / 3)} / mes</small>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="tools form-actions">
          <button type="submit" id="save-settings" disabled={busy || !dirty}>{busy ? 'Guardando…' : 'Guardar precios'}</button>
          <button type="button" className="secondary" disabled={busy || !dirty} onClick={() => { setRows(toRows(config)); setStatus(''); }}>Descartar cambios</button>
          {dirty && <span className="unsaved">Tenés cambios sin guardar</span>}
        </div>
        <p id="settings-status" role="status">{status}</p>
      </form>
    </section>
  );
}
