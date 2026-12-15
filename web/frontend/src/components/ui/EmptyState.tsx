import type { ReactNode } from 'react';
import { IconSquare } from './IconSquare';

export function EmptyState({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="dc-empty">
      {icon ? <IconSquare size={44}>{icon}</IconSquare> : null}
      <p className="dc-empty__title">{title}</p>
      {text ? <p className="dc-empty__text">{text}</p> : null}
      {action}
    </div>
  );
}
