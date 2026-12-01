import {useState, type FormEvent} from 'react';
import {api} from '../lib/api';

export default function Login({onLoggedIn}: {onLoggedIn: () => void}) {
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true);
    try {
      await api('login', {method: 'POST', body: JSON.stringify({password: new FormData(form).get('password')})});
      form.reset();
      onLoggedIn();
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'No se pudo ingresar');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section id="login" className="panel login">
      <h1>Tu espacio de gestión</h1>
      <p>Ingresá para consultar pedidos y datos de compradores.</p>
      <form id="login-form" onSubmit={submit}>
        <label>
          Contraseña de administración
          <input name="password" type="password" autoComplete="current-password" required />
        </label>
        <button disabled={busy}>Ingresar al panel</button>
      </form>
      <p id="login-status" role="status">{status}</p>
    </section>
  );
}
