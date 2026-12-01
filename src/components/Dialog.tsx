import {useEffect, useRef, type DialogHTMLAttributes} from 'react';

type Props = DialogHTMLAttributes<HTMLDialogElement> & {open: boolean; onClose: () => void};

/** <dialog> nativo controlado por estado: abre con showModal() y avisa cuando se cierra (Esc incluido). */
export default function Dialog({open, onClose, children, ...rest}: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} {...rest}>
      {children}
    </dialog>
  );
}
