import {useEffect, useRef, useState, type FormEvent} from 'react';
import '../styles/payment.css';
import {binFromCard, canRetry, loadSdk, paywayCall, tokenBinMatches, type PaymentView} from '../lib/payway';

const UUID = /^[0-9a-f-]{36}$/;

/** Deja solo dígitos en los campos numéricos (acepta tarjetas escritas o pegadas con espacios o guiones). */
const digitsOnly = (e: FormEvent<HTMLInputElement>) => {
  const el = e.currentTarget;
  const clean = el.value.replace(/\D/g, '');
  if (clean !== el.value) el.value = clean;
};

/** Datos de la tarjeta: nunca se envían al servidor propio; solo el token y los 6 primeros dígitos. */
function clearCardFields(form: HTMLFormElement) {
  form.querySelectorAll('input').forEach(x => {
    if (x.type !== 'hidden') x.value = '';
  });
}

export default function Payment({orderId}: {orderId: string}) {
  const form = useRef<HTMLFormElement>(null);
  const card = useRef<HTMLInputElement>(null);
  const sdk = useRef<any>(null);
  const [result, setResult] = useState('Verificando configuración…');
  const [showForm, setShowForm] = useState(false);
  const [showRetry, setShowRetry] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.title = 'BBbox · Pago con Cabal';
    (async () => {
      try {
        if (!UUID.test(orderId)) throw new Error('Primero registrá un pedido de un mes desde la tienda.');
        const config = await paywayCall('config');
        await loadSdk();
        const Decidir = (window as any).Decidir;
        if (typeof Decidir !== 'function') throw new Error('No cargó el SDK de Payway. Actualizá la página.');
        sdk.current = new Decidir(config.endpoint, true);
        sdk.current.setPublishableKey(config.publicKey);
        sdk.current.setTimeout(10000);
        const saved = await paywayCall<{payment: PaymentView | null}>('status', {orderId});
        if (saved.payment) {
          setResult((saved.payment.message || '') + ' Este resultado pertenece al intento anterior; todavía no se envió otro pago.');
          setShowRetry(canRetry(saved.payment));
          return;
        }
        setShowForm(true);
        setResult('Lista para probar. La tarjeta se envía directamente a Payway para generar un token.');
      } catch (e) {
        setResult(e instanceof Error ? e.message : 'No se pudo completar la prueba');
      }
    })();
  }, [orderId]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!form.current || !sdk.current) return;
    setBusy(true);
    setResult('Validando tarjeta de prueba con Payway…');
    const formEl = form.current;
    try {
      sdk.current.createToken(formEl, async (status: number, response: any) => {
        if (status !== 200 && status !== 201) {
          setResult('Payway no pudo generar el token. Revisá los datos de prueba y la vigencia de la tarjeta.');
          setBusy(false);
          return;
        }
        const token = response.id || response.token;
        const bin = binFromCard(card.current?.value || '');
        if (!tokenBinMatches(bin, response.bin)) {
          clearCardFields(formEl);
          setResult('El BIN de la tokenización no coincide con los primeros seis dígitos de la tarjeta de prueba. No se envió el pago. Necesitamos verificar el formato de respuesta del SDK.');
          setShowForm(false);
          return;
        }
        if (!token) {
          setResult('Payway no devolvió un token válido.');
          setBusy(false);
          return;
        }
        clearCardFields(formEl);
        try {
          const data = await paywayCall<PaymentView>('charge', {orderId, token, bin});
          setResult((data.message || 'Estado: ' + data.status) + (data.paymentId ? ' · Operación Payway: ' + data.paymentId : ''));
        } catch (err) {
          setResult((err instanceof Error ? err.message : 'Error') + ' Consultá el estado antes de repetir.');
        }
        setShowForm(false);
      });
    } catch {
      setResult('No pudimos iniciar la tokenización. Actualizá para volver a intentar.');
      setBusy(false);
    }
  };

  const check = async () => {
    try {
      const d = await paywayCall<{payment: PaymentView | null}>('status', {orderId});
      setResult(
        d.payment
          ? (d.payment.message || 'Estado de prueba: ' + d.payment.status) + (d.payment.paymentId ? ' · Payway ' + d.payment.paymentId : '')
          : 'Todavía no hay un intento registrado para este pedido.'
      );
    } catch (e) {
      setResult(e instanceof Error ? e.message : 'No se pudo consultar');
    }
  };

  const retry = async () => {
    try {
      const d = await paywayCall<{orderId: string}>('retry', {orderId});
      window.location.replace('/pago/' + d.orderId);
    } catch (e) {
      setResult(e instanceof Error ? e.message : 'No se pudo preparar el intento');
    }
  };

  return (
    <main>
      <a href="/">‹ Volver a BBbox</a>
      <h1>Pagá con tu tarjeta Cabal</h1>
      <p className="notice">
        AMBIENTE DE PRUEBA · No se cobra dinero real.<br />
        Usá únicamente la tarjeta Cabal de prueba provista por Payway. No ingreses una tarjeta real. Esta prueba incluye solo productos; el envío aún no se cotiza.
      </p>
      <p id="order-label">{UUID.test(orderId) ? 'Pedido ' + orderId.slice(0, 8) : ''}</p>
      {showRetry && (
        <button id="retry" type="button" onClick={retry}>Preparar un nuevo intento de prueba</button>
      )}
      <p id="result" role="status">{result}</p>
      <form id="payment-form" ref={form} hidden={!showForm} autoComplete="off" onSubmit={submit}>
        <label>
          Tarjeta Cabal de prueba
          <input ref={card} data-decidir="card_number" id="card-number" inputMode="numeric" autoComplete="off" pattern="[0-9]{16,19}" maxLength={23} onInput={digitsOnly} required />
        </label>
        <label>
          Titular de prueba
          <input data-decidir="card_holder_name" maxLength={80} required />
        </label>
        <div className="row">
          <label>
            Mes de vencimiento (MM)
            <input data-decidir="card_expiration_month" inputMode="numeric" pattern="(0[1-9]|1[0-2])" maxLength={2} onInput={digitsOnly} required />
          </label>
          <label>
            Año de vencimiento (AA)
            <input data-decidir="card_expiration_year" inputMode="numeric" pattern="[0-9]{2}" maxLength={2} onInput={digitsOnly} required />
          </label>
        </div>
        <div className="row">
          <label>
            Código de seguridad de prueba
            <input type="password" data-decidir="security_code" inputMode="numeric" autoComplete="off" pattern="[0-9]{3,4}" maxLength={4} onInput={digitsOnly} required />
          </label>
          <label>
            DNI de prueba
            <input data-decidir="card_holder_doc_number" inputMode="numeric" pattern="[0-9]{7,8}" maxLength={10} onInput={digitsOnly} required />
          </label>
        </div>
        <input type="hidden" data-decidir="card_holder_doc_type" value="dni" />
        <button id="pay" type="submit" disabled={busy}>Pagar con Cabal (prueba)</button>
      </form>
      <button id="check" type="button" onClick={check}>Ver resultado guardado de este pago</button>
    </main>
  );
}
