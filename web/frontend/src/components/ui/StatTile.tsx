import type { ReactNode } from 'react';
import { IconSquare, type Tone } from './IconSquare';

interface StatTileProps {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  tone?: Tone;
  onClick?: () => void;
}

export function StatTile({ label, value, hint, icon, tone, onClick }: StatTileProps) {
  const body = (
    <>
      <div className="dc-stat__top">
        <span className="dc-stat__label">{label}</span>
        {icon ? <IconSquare tone={tone}>{icon}</IconSquare> : null}
      </div>
      <span className="dc-stat__value">{value}</span>
      {hint ? <span className="dc-stat__hint">{hint}</span> : null}
    </>
  );
  return onClick ? (
    <button type="button" className="dc-stat" onClick={onClick}>
      {body}
    </button>
  ) : (
    <div className="dc-stat">{body}</div>
  );
}
