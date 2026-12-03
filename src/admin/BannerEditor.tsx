import {useEffect, useRef, useState, type ChangeEvent} from 'react';
import type {SiteConfig} from '../lib/api';
import type {SaveConfig} from './ProductsEditor';

const DEFAULT_BANNER = '/assets/img-4e2655d9.jpg';
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 2000000;

const readAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = reject;
    r.readAsDataURL(file);
  });

const imageSize = (src: string) =>
  new Promise<{width: number; height: number}>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({width: img.naturalWidth, height: img.naturalHeight});
    img.onerror = reject;
    img.src = src;
  });

type Props = {config: SiteConfig | null; error: string; onSave: SaveConfig};

export default function BannerEditor({config, error, onSave}: Props) {
  // undefined = sin cambios; null = volver al original; string = imagen nueva elegida.
  const [draft, setDraft] = useState<string | null | undefined>(undefined);
  const [info, setInfo] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraft(undefined);
    setInfo('');
  }, [config?.revision]);

  const current = config?.banner ?? null;
  const preview = draft === undefined ? current : draft;
  const dirty = draft !== undefined && draft !== current;

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (!IMAGE_TYPES.includes(f.type) || f.size > MAX_BYTES) {
      setStatus('Elegí una imagen JPG, PNG o WebP de hasta 2 MB.');
      e.target.value = '';
      return;
    }
    try {
      const data = await readAsDataUrl(f);
      const {width, height} = await imageSize(data);
      setDraft(data);
      setInfo(`${f.name} · ${width} × ${height} px · ${(f.size / 1024 / 1024).toFixed(2)} MB` + (width < 1600 ? ' · Es angosta: puede verse borrosa en pantallas grandes.' : ''));
      setStatus('Vista previa lista. Guardá para publicarla.');
    } catch {
      setStatus('No pudimos abrir esta imagen.');
    }
  };

  const reset = () => {
    setDraft(undefined);
    setInfo('');
    setStatus('');
    if (file.current) file.current.value = '';
  };

  const save = async () => {
    if (!dirty) return;
    setBusy(true);
    try {
      await onSave({banner: draft ?? null});
      setStatus(draft ? 'Banner publicado. La tienda lo muestra al abrirla o actualizarla.' : 'Se restauró el banner original.');
      if (file.current) file.current.value = '';
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'No se pudo guardar el banner');
    } finally {
      setBusy(false);
    }
  };

  if (!config) return <section className="panel"><p>{error || 'Cargando banner…'}</p></section>;

  return (
    <section className="panel" aria-labelledby="banner-title">
      <h2 id="banner-title">Banner principal</h2>
      <p>Es la imagen grande de arriba de la tienda. JPG, PNG o WebP, hasta 2 MB. Recomendado: 1920 × 640 px. Se muestra completa y proporcional.</p>

      <figure className="banner-preview">
        <img id="banner-preview" src={preview || DEFAULT_BANNER} alt="Vista previa del banner" />
        <figcaption id="banner-state">
          {draft === undefined
            ? current ? 'Banner personalizado publicado.' : 'Banner original publicado.'
            : draft ? 'Vista previa del banner nuevo (todavía no se publicó).' : 'Vista previa: se volverá al banner original.'}
          {info && <><br /><small>{info}</small></>}
        </figcaption>
      </figure>

      <label className="file-label">
        Elegir imagen nueva
        <input ref={file} id="banner-file" type="file" accept="image/jpeg,image/png,image/webp" onChange={onFile} />
      </label>

      <div className="tools form-actions">
        <button type="button" id="save-banner" disabled={busy || !dirty} onClick={save}>{busy ? 'Guardando…' : 'Publicar banner'}</button>
        {current && draft !== null && (
          <button type="button" className="secondary" id="restore-banner" disabled={busy} onClick={() => { setDraft(null); setInfo(''); setStatus('Guardá para volver al banner original.'); }}>
            Volver al banner original
          </button>
        )}
        {dirty && <button type="button" className="secondary" disabled={busy} onClick={reset}>Descartar</button>}
        {dirty && <span className="unsaved">Tenés cambios sin publicar</span>}
      </div>
      <p id="settings-status" role="status">{status}</p>
    </section>
  );
}
