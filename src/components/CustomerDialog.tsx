import {useState, type FormEvent} from 'react';
import {api, type Customer} from '../lib/api';
import type {CartItem} from '../lib/cart';
import {isPayable} from '../lib/products';
import Dialog from './Dialog';

type Props = {
  open: boolean;
  onClose: () => void;
  cart: CartItem[];
  /** Vuelve a pedir los precios al servidor antes de registrar el pedido. */
  refreshConfig: () => Promise<void>;
};

const FIELDS: {name: keyof Customer; label: string; autoComplete: string; type?: string; optional?: boolean}[] = [
  {name: 'name', label: 'Nombre y apellido', autoComplete: 'name'},
  {name: 'dni', label: 'DNI', autoComplete: 'off'},
  {name: 'phone', label: 'Teléfono / WhatsApp', autoComplete: 'tel', type: 'tel'},
  {name: 'email', label: 'Email', autoComplete: 'email', type: 'email'},
  {name: 'street', label: 'Calle', autoComplete: 'address-line1'},
  {name: 'number', label: 'Número', autoComplete: 'off'},
  {name: 'unit', label: 'Piso / departamento (opcional)', autoComplete: 'address-line2', optional: true},
  {name: 'city', label: 'Localidad', autoComplete: 'address-level2'},
  {name: 'province', label: 'Provincia', autoComplete: 'address-level1'},
  {name: 'postcode', label: 'Código postal', autoComplete: 'postal-code'}
];

export default function CustomerDialog({open, onClose, cart, refreshConfig}: Props) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [done, setDone] = useState(false);

  // Al cerrar se remonta el formulario para no dejar datos personales cargados en pantalla.
  const [formKey, setFormKey] = useState(0);
  const close = () => {
    setStatus('');
    setDone(false);
    setFormKey(k => k + 1);
    onClose();
  };

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true);
    try {
      await refreshConfig().catch(() => {
        throw new Error('No pudimos verificar los precios. Intentá nuevamente.');
      });
      const customer = Object.fromEntries(new FormData(form)) as unknown as Customer;
      const order = await api<{id: string}>('orders', {method: 'POST', body: JSON.stringify({customer, items: cart.map(x => ({productId: x.id, qty: x.qty}))})});
      if (isPayable(cart.map(x => x.id))) {
        // Carga completa de la página de pago: así no queda el CSS de la landing aplicado.
        window.location.assign('/pago/' + order.id);
        return;
      }
      setDone(true);
      setStatus(
        'Pedido ' + order.id.slice(0, 8) + ' registrado. Está pendiente de pago; todavía no confirma una compra. ' +
          'El pago de las suscripciones de 3 meses todavía no está habilitado: te contactaremos. No vuelvas a enviarlo.'
      );
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'No se pudo registrar el pedido');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog id="customer-checkout" open={open} onClose={close}>
      <button type="button" className="close" id="customer-close" aria-label="Cerrar" onClick={close}>×</button>
      <h2>Tu experiencia BBbox empieza acá</h2>
      <p>Completá tus datos para registrar tu pedido. El envío todavía no está habilitado.</p>
      <form id="customer-form" key={formKey} onSubmit={submit}>
        <div className="customer-grid">
          {FIELDS.map(f => (
            <label key={f.name}>
              {f.label}
              <input name={f.name} type={f.type || 'text'} autoComplete={f.autoComplete} maxLength={150} required={!f.optional} disabled={done} />
            </label>
          ))}
        </div>
        <p className="customer-privacy">Usaremos estos datos para gestionar tu pedido y coordinar su entrega.</p>
        <label className="customer-consent">
          <input type="checkbox" required disabled={done} /> Confirmo mis datos y autorizo su uso para gestionar este pedido.
        </label>
        <button className="button" type="submit" disabled={busy} hidden={done}>
          Continuar al pago
        </button>
        <p id="customer-status" role="status">{status}</p>
      </form>
    </Dialog>
  );
}
