export type Section = 'pedidos' | 'productos' | 'banner';

export const SECTIONS: {id: Section; label: string}[] = [
  {id: 'pedidos', label: 'Pedidos'},
  {id: 'productos', label: 'Productos'},
  {id: 'banner', label: 'Banner'}
];

/** Sección a partir del hash de la URL (/admin#productos). Por defecto, Pedidos. */
export const sectionFromHash = (hash: string): Section => SECTIONS.find(s => '#' + s.id === hash)?.id ?? 'pedidos';

type Props = {active: Section; onChange: (s: Section) => void; pendingCount: number};

export default function AdminNav({active, onChange, pendingCount}: Props) {
  return (
    <nav className="admin-nav" aria-label="Secciones del panel">
      {SECTIONS.map(s => (
        <a
          key={s.id}
          href={'#' + s.id}
          className={s.id === active ? 'active' : undefined}
          aria-current={s.id === active ? 'page' : undefined}
          onClick={e => {
            e.preventDefault();
            onChange(s.id);
          }}
        >
          {s.label}
          {s.id === 'pedidos' && pendingCount > 0 && (
            <span className="nav-badge" aria-label={pendingCount + ' pendientes'}>{pendingCount}</span>
          )}
        </a>
      ))}
    </nav>
  );
}
