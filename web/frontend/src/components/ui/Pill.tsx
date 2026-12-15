import type { ReactNode } from 'react';

export type PillTone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'info';

export function Pill({ tone = 'neutral', dot, children }: { tone?: PillTone; dot?: boolean; children: ReactNode }) {
  return (
    <span className={`dc-pill${tone === 'neutral' ? '' : ` dc-pill--${tone}`}`}>
      {dot ? <span className="dc-pill__dot" aria-hidden="true" /> : null}
      {children}
    </span>
  );
}

/** Pílula de filtro (toggle). */
export function FilterPill({ active, count, onClick, children }: { active: boolean; count?: number; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="dc-pill" aria-pressed={active} onClick={onClick}>
      {children}
      {count !== undefined ? <span className="dc-pill__count">{count}</span> : null}
    </button>
  );
}

export function Bar({ value, label }: { value: number; label?: string }) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className="dc-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <span style={{ width: `${pct}%` }} />
    </div>
  );
}
