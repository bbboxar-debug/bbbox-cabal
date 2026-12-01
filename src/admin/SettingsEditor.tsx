import {useEffect, useState, type ChangeEvent, type FormEvent} from 'react';
import {api, type SiteConfig} from '../lib/api';
import {money} from '../lib/money';
import {finalPrice} from '../lib/products';

type Row = {list: string; discount: string; extra: string};
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const readAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = reject;
    r.readAsDataURL(file);
  });

const checkImage = (src: string) =>
  new Promise<void>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve();
    img.onerror = reject;
    img.src = src;
  });

export default function SettingsEditor() {
  const [settings, setSettings] = useState<SiteConfig | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [banner, setBanner] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  const apply = (cfg: SiteConfig) => {
    setSettings(cfg);
    setBanner(cfg.banner);
    setRows(cfg.products.map(p => ({list: String(p.list), discount: String(p.discount), extra: String(p.extra)})));
  };

  useEffect(() => {
    api<SiteConfig>('config').then(apply).catch(e => setStatus(e.message));
  }, []);

  const setCell = (i: number, key: keyof Row, value: string) =>
    setRows(rs => rs.map((r, n) => (n === i ? {...r, [key]: value} : r)));

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!IMAGE_TYPES.includes(file.type) || file.size > 2000000) {
      setStatus('Elegí una imagen JPG, PNG o WebP de hasta 2 MB.');
      e.target.value = '';
      return;
    }
    try {
      const data = await readAsDataUrl(file);
      await checkImage(data);
      setBanner(data);
      setStatus('Vista previa lista. Guardá para publicar el cambio.');
    } catch {
      setStatus('No pudimos abrir esta imagen.');
    }
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setBusy(true);
    try {
      const products = settings.products.map((p, i) => ({
        ...p,
        list: Number(rows[i].list),
        discount: Number(rows[i].discount),
        extra: Number(rows[i].extra)
      }));
      apply(await api<SiteConfig>('config', {method: 'PUT', body: JSON.stringify({products, banner, revision: settings.revision})}));
      setStatus('Cambios guardados. La landing los mostrará al abrirla o actualizarla.');
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'No se pudo guardar');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel" style={{margin: '24px 0'}}>
      <h2>Precios y banner principal</h2>
      <p>Modificá los precios de lista y descuentos. El precio final se calcula automáticamente para la landing y los nuevos pedidos. Los pedidos anteriores conservan su importe original.</p>
      <form id="settings-form" onSubmit={save}>
        <div className="scroll">
          <table>
            <thead>
              <tr><th>PLAN</th><th>LISTA ARS</th><th>CABAL %</th><th>ADICIONAL %</th><th>FINAL ARS</th></tr>
            </thead>
            <tbody id="price-editors">
              {settings?.products.map((p, i) => {
                const r = rows[i];
                if (!r) return null;
                return (
                  <tr key={p.id}>
                    <td>{p.name}</td>
                    <td><input type="number" required min={1} max={100000000} step={1} style={{width: 135}} value={r.list} onChange={e => setCell(i, 'list', e.target.value)} /></td>
                    <td><input type="number" required min={0} max={90} step={0.1} style={{width: 85}} value={r.discount} onChange={e => setCell(i, 'discount', e.target.value)} /></td>
                    <td><input type="number" required min={0} max={90} step={0.1} style={{width: 85}} disabled={p.months === 1} value={r.extra} onChange={e => setCell(i, 'extra', e.target.value)} /></td>
                    <td className="calculated">{money(finalPrice(Number(r.list), Number(r.discount), Number(r.extra)))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <h2>Banner principal</h2>
        <p>JPG, PNG o WebP, máximo 2 MB. Recomendado: 1920 × 640 px. Se mostrará completo y proporcional.</p>
        <input id="banner-file" type="file" accept="image/jpeg,image/png,image/webp" onChange={onFile} />
        <img id="banner-preview" alt="Vista previa del nuevo banner" hidden={!banner} src={banner || undefined} style={{width: '100%', maxHeight: 240, objectFit: 'contain', borderRadius: 10}} />
        <p id="banner-state">{banner ? 'Banner personalizado seleccionado.' : 'Se utilizará el banner original aprobado.'}</p>
        <button type="button" className="secondary" id="restore-banner" onClick={() => { setBanner(null); setStatus('Guardá para restaurar el banner original.'); }}>
          Usar banner original
        </button>
        <button type="submit" id="save-settings" disabled={busy}>Guardar precios y banner</button>
        <p id="settings-status" role="status">{status}</p>
      </form>
    </section>
  );
}
