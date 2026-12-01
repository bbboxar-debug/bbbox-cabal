import {lazy, Suspense} from 'react';

// Cada ruta es un chunk aparte. Se navega entre rutas con carga completa de página,
// así el CSS de la landing (global) nunca se mezcla con el de admin o el de pago.
const Landing = lazy(() => import('./pages/Landing'));
const Admin = lazy(() => import('./pages/Admin'));
const Payment = lazy(() => import('./pages/Payment'));

export default function App() {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  const orderId = path.startsWith('/pago/') ? path.slice('/pago/'.length) : null;
  return (
    <Suspense fallback={null}>
      {path === '/admin' || path === '/admin.html' ? <Admin /> : orderId !== null ? <Payment orderId={orderId} /> : <Landing />}
    </Suspense>
  );
}
