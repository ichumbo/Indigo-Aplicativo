import type { ReactNode } from 'react';

export interface TabItem<K extends string> {
  id: K;
  label: ReactNode;
  count?: number;
}

export function Tabs<K extends string>({ items, value, onChange, label }: { items: TabItem<K>[]; value: K; onChange: (id: K) => void; label: string }) {
  return (
    <div className="dc-tabs" role="tablist" aria-label={label}>
      {items.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={t.id === value}
          className="dc-tab"
          onClick={() => onChange(t.id)}
        >
          {t.label}
          {t.count !== undefined ? <span className="dc-tab__count">{t.count}</span> : null}
        </button>
      ))}
    </div>
  );
}
