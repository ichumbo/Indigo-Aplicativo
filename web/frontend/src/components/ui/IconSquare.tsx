import type { ReactNode } from 'react';

export type Tone = 'brand' | 'success' | 'warning' | 'danger' | 'neutral';

export function IconSquare({ children, tone = 'brand', size }: { children: ReactNode; tone?: Tone; size?: number }) {
  return (
    <span
      className={`dc-icon-sq${tone === 'brand' ? '' : ` dc-icon-sq--${tone}`}`}
      style={size ? { width: size, height: size } : undefined}
      aria-hidden="true"
    >
      {children}
    </span>
  );
}
