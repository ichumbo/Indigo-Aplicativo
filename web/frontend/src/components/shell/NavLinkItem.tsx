import { NavLink } from 'react-router-dom';
import type { NavItem } from './nav';

/** Item da sidebar. No modo recolhido o rótulo vira tooltip (data-tip). */
export function NavLinkItem({ item, count }: { item: NavItem; count?: number }) {
  const Icon = item.icon;
  const showCount = count !== undefined && count > 0;
  const label = showCount ? `${item.label} (${count})` : item.label;
  return (
    <NavLink to={item.to} end={item.to === '/dashboard'} className="dc-nav__link" data-tip={item.label} data-tour={`nav${item.to.replace(/\//g, '.')}`} aria-label={label}>
      <Icon size={18} strokeWidth={1.9} aria-hidden="true" />
      <span className="dc-nav__label">{item.label}</span>
      {showCount ? (
        <span className={`dc-nav__count${item.alert ? ' dc-nav__count--alert' : ''}`} aria-hidden="true">
          {count! > 99 ? '99+' : count}
        </span>
      ) : null}
    </NavLink>
  );
}
