import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { NavLink, useLocation } from 'react-router-dom';
import { LogOut, MoreHorizontal } from 'lucide-react';
import { BOTTOM_NAV, NAV_GROUPS } from './nav';
import { useCounters } from './useCounters';
import { useDismiss } from '../ui/useDismiss';
import { Avatar } from '../ui/Avatar';

interface Props {
  user: { name: string; avatar?: string | null; plan: string };
  onLogout: () => void;
}

const BOTTOM_SET = new Set(BOTTOM_NAV.map((i) => i.to));

/** Barra inferior (<900px): 4 atalhos do app + "Mais" com o restante. */
export function BottomNav({ user, onLogout }: Props) {
  const counters = useCounters();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  useDismiss(sheetRef, open, () => setOpen(false), btnRef);
  const moreActive = !BOTTOM_NAV.some((i) => pathname === i.to || pathname.startsWith(`${i.to}/`));

  return (
    <>
      <nav className="dc-bottomnav" aria-label="Navegação">
        {BOTTOM_NAV.map((item) => {
          const Icon = item.icon;
          const count = item.counter ? counters[item.counter] : 0;
          return (
            <NavLink key={item.to} to={item.to} end={item.to === '/dashboard'} data-tour={`nav${item.to.replace(/\//g, '.')}`} aria-label={count ? `${item.label} (${count})` : item.label}>
              <Icon size={20} aria-hidden="true" />
              <span>{item.label}</span>
              {count > 0 ? <span className={`dc-nav__count${item.alert ? ' dc-nav__count--alert' : ''}`} aria-hidden="true">{count > 99 ? '99+' : count}</span> : null}
            </NavLink>
          );
        })}
        <button ref={btnRef} type="button" data-tour="nav.more" className={moreActive ? 'active' : undefined} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          <MoreHorizontal size={20} aria-hidden="true" />
          <span>Mais</span>
        </button>
      </nav>
      {open
        ? createPortal(
            <>
              <div className="dc-overlay dc-overlay--sheet" aria-hidden="true" />
              <div ref={sheetRef} className="dc-sheet" role="dialog" aria-modal="true" aria-label="Mais opções">
                <div className="dc-sheet__user">
                  <Avatar src={user.avatar} name={user.name} large />
                  <span>
                    <b>{user.name}</b>
                    <small>{user.plan}</small>
                  </span>
                </div>
                {NAV_GROUPS.map((g) => {
                  const items = g.items.filter((i) => !BOTTOM_SET.has(i.to));
                  if (!items.length) return null;
                  return (
                    <div key={g.id} className="dc-sheet__group">
                      <p className="dc-nav__section">{g.label}</p>
                      <div className="dc-sheet__grid">
                        {items.map((i) => {
                          const Icon = i.icon;
                          return (
                            <NavLink key={i.to} to={i.to} className="dc-sheet__item" onClick={() => setOpen(false)}>
                              <Icon size={18} aria-hidden="true" />
                              <span>{i.label}</span>
                            </NavLink>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
                <button type="button" className="dc-menu__item dc-menu__item--danger dc-sheet__logout" onClick={onLogout}>
                  <LogOut size={16} aria-hidden="true" /> Sair
                </button>
              </div>
            </>,
            document.body,
          )
        : null}
    </>
  );
}
