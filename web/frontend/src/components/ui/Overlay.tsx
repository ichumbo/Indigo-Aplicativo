import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface PanelProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}

function usePanel(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const node = ref.current;
    const first = node?.querySelector<HTMLElement>('input, textarea, select, button:not([data-close])');
    (first ?? node)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, [open]);
  return ref;
}

function Panel({ kind, open, onClose, title, children, footer, className }: PanelProps & { kind: 'drawer' | 'modal' }) {
  const ref = usePanel(open, onClose);
  if (!open) return null;
  return createPortal(
    <>
      <div className="dc-overlay" onClick={onClose} aria-hidden="true" />
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined} className={[`dc-${kind}`, className].filter(Boolean).join(' ')}>
        <div className="dc-panel__head">
          <h2 className="dc-panel__title">{title}</h2>
          <button type="button" data-close className="dc-btn dc-btn--ghost dc-btn--icon dc-btn--sm" onClick={onClose} aria-label="Fechar">
            <X size={16} />
          </button>
        </div>
        <div className="dc-panel__body">{children}</div>
        {footer ? <div className="dc-panel__foot">{footer}</div> : null}
      </div>
    </>,
    document.body,
  );
}

export function Drawer(props: PanelProps) {
  return <Panel kind="drawer" {...props} />;
}

export function Modal(props: PanelProps) {
  return <Panel kind="modal" {...props} />;
}
