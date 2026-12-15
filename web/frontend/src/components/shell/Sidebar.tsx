import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronsUpDown, LogOut, Palette, PanelLeftClose, PanelLeftOpen, UserRound } from 'lucide-react';
import { NAV_GROUPS } from './nav';
import { NavLinkItem } from './NavLinkItem';
import { useCounters } from './useCounters';
import { usePersistedFlag } from './useSidebarCollapsed';
import { Avatar } from '../ui/Avatar';
import { useDismiss } from '../ui/useDismiss';
import { DevstepCredit } from '../common/DevstepCredit';

interface Props {
  brandName: string;
  logoUrl: string | null;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  user: { name: string; avatar?: string | null; plan: string };
  onLogout: () => void;
}

export function BrandLogo({ collapsed, logoUrl, brandName }: { collapsed?: boolean; logoUrl: string | null; brandName: string }) {
  if (logoUrl) {
    return (
      <span className="dc-brand__custom">
        <img src={logoUrl} alt="" width={30} height={30} />
        {collapsed ? null : <span className="dc-brand__name">{brandName}</span>}
      </span>
    );
  }
  return collapsed ? (
    <img className="dc-brand__mark" src="/brand/dragon-mark.png?v=4" alt="DragonCorp" width={30} height={30} />
  ) : (
    <img className="dc-brand__logo" src="/logotipo-white.png?v=4" alt="DragonCorp" width={134} height={30} />
  );
}

function UserMenu({ user, collapsed, onLogout }: { user: Props['user']; collapsed: boolean; onLogout: () => void }) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  useDismiss(menuRef, open, () => setOpen(false), btnRef);
  const close = () => setOpen(false);
  return (
    <div className="dc-usermenu">
      <button
        ref={btnRef}
        type="button"
        className="dc-usermenu__btn"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Conta de ${user.name}`}
        data-tip={collapsed ? user.name : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        <Avatar src={user.avatar} name={user.name} />
        <span className="dc-usermenu__text">
          <span className="dc-usermenu__name">{user.name}</span>
          <span className="dc-usermenu__plan">{user.plan}</span>
        </span>
        <ChevronsUpDown size={15} className="dc-usermenu__chev" aria-hidden="true" />
      </button>
      {open ? (
        <div ref={menuRef} className="dc-menu dc-menu--up" role="menu" aria-label="Conta">
          <Link role="menuitem" to="/configuracoes" className="dc-menu__item" onClick={close}>
            <UserRound size={16} aria-hidden="true" /> Perfil e conta
          </Link>
          <Link role="menuitem" to="/configuracoes?aba=identidade" className="dc-menu__item" onClick={close}>
            <Palette size={16} aria-hidden="true" /> Identidade visual
          </Link>
          <div className="dc-menu__sep" role="separator" />
          <button role="menuitem" type="button" className="dc-menu__item dc-menu__item--danger" onClick={onLogout}>
            <LogOut size={16} aria-hidden="true" /> Sair
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function ShellSidebar({ brandName, logoUrl, collapsed, onToggleCollapsed, user, onLogout }: Props) {
  const counters = useCounters();
  const [toolsOpen, toggleTools] = usePersistedFlag('dc_nav_tools_open_v1', false);
  return (
    <aside className="dc-sidebar" aria-label="Navegação principal">
      <div className="dc-brand">
        <Link to="/dashboard" className="dc-brand__home" aria-label="Início — DragonCorp">
          <BrandLogo collapsed={collapsed} logoUrl={logoUrl} brandName={brandName} />
        </Link>
        <button
          type="button"
          className="dc-iconbtn dc-brand__toggle"
          onClick={onToggleCollapsed}
          aria-label={collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
          aria-pressed={collapsed}
          data-tip={collapsed ? 'Expandir menu' : undefined}
        >
          {collapsed ? <PanelLeftOpen size={18} aria-hidden="true" /> : <PanelLeftClose size={18} aria-hidden="true" />}
        </button>
      </div>
      <nav className="dc-nav" aria-label="Seções">
        {NAV_GROUPS.map((group) => {
          const hidden = group.collapsible && !toolsOpen && !collapsed;
          return (
            <div className="dc-nav__group" key={group.id} role="group" aria-labelledby={`nav-${group.id}`}>
              {group.collapsible ? (
                <button
                  type="button"
                  id={`nav-${group.id}`}
                  className="dc-nav__section dc-nav__section--btn"
                  aria-expanded={!hidden}
                  aria-controls={`nav-items-${group.id}`}
                  onClick={toggleTools}
                >
                  {group.label}
                  <ChevronDown size={14} aria-hidden="true" data-open={!hidden} />
                </button>
              ) : (
                <p className="dc-nav__section" id={`nav-${group.id}`}>
                  {group.label}
                </p>
              )}
              <div id={`nav-items-${group.id}`} className="dc-nav__items" hidden={hidden}>
                {group.items.map((item) => (
                  <NavLinkItem key={item.to} item={item} count={item.counter ? counters[item.counter] : undefined} />
                ))}
              </div>
            </div>
          );
        })}
      </nav>
      <div className="dc-sidebar__foot">
        <UserMenu user={user} collapsed={collapsed} onLogout={onLogout} />
        <DevstepCredit className="devstep-credit--quiet" />
      </div>
    </aside>
  );
}
