export const money = (n: number, maxFractionDigits = 0) =>
  new Intl.NumberFormat('es-AR', {style: 'currency', currency: 'ARS', maximumFractionDigits: maxFractionDigits}).format(n);

export const formatDate = (s: string | null | undefined) =>
  s ? new Date(s).toLocaleString('es-AR', {timeZone: 'America/Argentina/Buenos_Aires'}) : 'Pendiente';
