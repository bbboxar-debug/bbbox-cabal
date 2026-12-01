import {useEffect, useRef, useState, type FormEvent, type KeyboardEvent} from 'react';
import {api, ApiError} from '../lib/api';

type Props = {
  onLoggedIn: () => void;
  /** Mensaje para mostrar arriba del formulario (por ejemplo, "Tu sesión venció"). */
  notice?: string;
};

/** Traduce la respuesta del servidor a un mensaje útil. */
function loginError(e: unknown) {
  if (e instanceof ApiError) {
    if (e.status === 401) return 'La contraseña no es correcta. Revisala e intentá de nuevo.';
    if (e.status === 429) return 'Hubo demasiados intentos desde esta conexión. Esperá 15 minutos y volvé a probar.';
    if (e.status === 503) return 'El acceso todavía no está configurado en Netlify (faltan ADMIN_PASSWORD o SESSION_SECRET).';
    return e.message;
  }
  return 'No pudimos conectar con el servidor. Revisá tu conexión e intentá de nuevo.';
}

export default function Login({onLoggedIn, notice}: Props) {
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus();
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!password || busy) return;
    setBusy(true);
    setError('');
    try {
      await api('login', {method: 'POST', body: JSON.stringify({password})});
      setPassword('');
      onLoggedIn();
    } catch (err) {
      setError(loginError(err));
      input.current?.select();
    } finally {
      setBusy(false);
    }
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => setCapsLock(e.getModifierState?.('CapsLock') ?? false);

  return (
    <section id="login" className="panel login" aria-labelledby="login-title">
      <div className="login-brand" aria-hidden="true">BBbox</div>
      <h1 id="login-title">Tu espacio de gestión</h1>
      <p className="login-sub">Ingresá para ver pedidos, actualizar precios y cambiar el banner.</p>
      {notice && <p className="notice login-notice" role="status">{notice}</p>}
      <form id="login-form" onSubmit={submit} noValidate>
        <label htmlFor="admin-password">Contraseña de administración</label>
        <div className="password-field">
          <input
            ref={input}
            id="admin-password"
            name="password"
            type={visible ? 'text' : 'password'}
            autoComplete="current-password"
            required
            value={password}
            onChange={e => setPassword(e.target.value)}
            onKeyDown={onKey}
            onKeyUp={onKey}
            aria-invalid={!!error}
            aria-describedby={error ? 'login-status' : undefined}
          />
          <button
            type="button"
            className="ghost"
            onClick={() => setVisible(v => !v)}
            aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
            aria-pressed={visible}
          >
            {visible ? 'Ocultar' : 'Mostrar'}
          </button>
        </div>
        {capsLock && <p className="hint">Las mayúsculas están activadas.</p>}
        <button type="submit" className="login-submit" disabled={busy || !password}>
          {busy ? 'Ingresando…' : 'Ingresar al panel'}
        </button>
      </form>
      <p id="login-status" role="alert" className="error">{error}</p>
      <p className="login-foot">La sesión dura 8 horas. Si trabajás en una computadora compartida, tocá “Salir” al terminar.</p>
    </section>
  );
}
