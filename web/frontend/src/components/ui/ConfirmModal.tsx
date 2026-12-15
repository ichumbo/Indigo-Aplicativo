import type { ReactNode } from 'react';
import { Modal } from './Overlay';
import { Button } from './Button';

/** Confirmação de ação destrutiva no lugar de window.confirm(). */
export function ConfirmModal({
  open,
  title,
  children,
  confirmLabel = 'Excluir',
  busy,
  error,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel?: string;
  busy?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      className="sc-modal--sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button variant="danger" onClick={onConfirm} disabled={busy}>
            {busy ? 'Excluindo…' : confirmLabel}
          </Button>
        </>
      }
    >
      <div className="sc-confirm">{children}</div>
      {error ? <p className="dc-form-error sc-confirm__error" role="alert">{error}</p> : null}
    </Modal>
  );
}
