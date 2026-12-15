import { createContext, use, useCallback, useMemo, useState, type ReactNode } from 'react';
import { CheckCircle2, AlertTriangle } from 'lucide-react';

type ToastKind = 'success' | 'error';
interface ToastItem { id: number; text: string; kind: ToastKind }

const ToastContext = createContext<{ show: (text: string, kind?: ToastKind) => void } | null>(null);

let seq = 0;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const show = useCallback((text: string, kind: ToastKind = 'success') => {
    const id = ++seq;
    setItems((cur) => [...cur, { id, text, kind }]);
    window.setTimeout(() => setItems((cur) => cur.filter((t) => t.id !== id)), 3600);
  }, []);
  const value = useMemo(() => ({ show }), [show]);
  return (
    <ToastContext value={value}>
      {children}
      <div className="dc-toasts" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`dc-toast${t.kind === 'error' ? ' dc-toast--error' : ''}`}>
            {t.kind === 'error' ? <AlertTriangle size={16} color="var(--dc-danger)" /> : <CheckCircle2 size={16} color="var(--dc-success)" />}
            {t.text}
          </div>
        ))}
      </div>
    </ToastContext>
  );
}

export function useToast() {
  const ctx = use(ToastContext);
  if (!ctx) throw new Error('useToast fora do ToastProvider');
  return ctx;
}
