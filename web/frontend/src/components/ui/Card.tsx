import type { HTMLAttributes, ReactNode } from 'react';

interface CardProps extends HTMLAttributes<HTMLElement> {
  flush?: boolean;
  as?: 'section' | 'div' | 'article';
}

export function Card({ flush, as: Tag = 'section', className, children, ...rest }: CardProps) {
  return (
    <Tag className={['dc-card', flush && 'dc-card--flush', className].filter(Boolean).join(' ')} {...rest}>
      {children}
    </Tag>
  );
}

export function CardHead({ title, icon, action }: { title: ReactNode; icon?: ReactNode; action?: ReactNode }) {
  return (
    <header className="dc-card__head">
      <h2 className="dc-card__title">
        {icon}
        {title}
      </h2>
      {action}
    </header>
  );
}
