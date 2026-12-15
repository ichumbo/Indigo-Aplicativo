import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ChevronRight, Dumbbell, Search, UserPlus } from 'lucide-react';
import { pageTitle } from './nav';
import { NotificationsPopover } from './NotificationsPopover';
import { BrandLogo } from './Sidebar';

interface Props {
  brandName: string;
  logoUrl: string | null;
  onOpenPalette: (query?: string) => void;
}

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

/** Ação primária conforme a página (evita duplicar botões do cabeçalho da página). */
function primaryFor(pathname: string) {
  const student = pathname.match(/^\/alunos\/([^/]+)$/)?.[1];
  if (student) return { label: 'Montar treino', to: `/treinos/novo?studentId=${student}`, icon: Dumbbell };
  if (pathname === '/alunos') return { label: 'Novo aluno', to: '/alunos?novo=1', icon: UserPlus };
  if (pathname === '/dashboard') return { label: 'Montar treino', to: '/treinos/novo', icon: Dumbbell };
  return null;
}

export function ShellTopbar({ brandName, logoUrl, onOpenPalette }: Props) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const crumb = pageTitle(pathname);
  const action = primaryFor(pathname);
  return (
    <header className="dc-topbar">
      <Link to="/dashboard" className="dc-topbar__mark" aria-label="Início — DragonCorp">
        <BrandLogo collapsed logoUrl={logoUrl} brandName={brandName} />
      </Link>
      <nav className="dc-crumb" aria-label="Você está em">
        {crumb.section ? (
          <>
            <span className="dc-crumb__section">{crumb.section}</span>
            <ChevronRight size={14} aria-hidden="true" className="dc-crumb__sep" />
          </>
        ) : null}
        <span className="dc-crumb__title" aria-current="page">{crumb.title}</span>
      </nav>
      <button type="button" className="dc-searchbtn" onClick={() => onOpenPalette('')} aria-label="Buscar alunos, páginas e ações" aria-keyshortcuts={isMac ? 'Meta+K' : 'Control+K'}>
        <Search size={16} aria-hidden="true" />
        <span className="dc-searchbtn__text">Buscar alunos, páginas, ações…</span>
        <kbd className="dc-kbd">{isMac ? '⌘K' : 'Ctrl K'}</kbd>
      </button>
      <div className="dc-topbar__right">
        <NotificationsPopover />
        {action ? (
          <button type="button" className="dc-btn dc-btn--primary dc-btn--sm dc-topbar__cta" onClick={() => navigate(action.to)}>
            <action.icon size={16} aria-hidden="true" />
            <span>{action.label}</span>
          </button>
        ) : null}
      </div>
    </header>
  );
}
