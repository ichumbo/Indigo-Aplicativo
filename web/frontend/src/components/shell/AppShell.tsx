import { Suspense, useCallback, useEffect, useState } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { apiClient } from '../../api/client';
import { applyBrandTheme, isValidHex } from '../../utils/color-contrast-utils';
import { WorkspaceProvider } from '../../workspace/WorkspaceContext';
import { ToastProvider } from '../ui/Toast';
import { ErrorBoundary } from '../common/ErrorBoundary';
import { DevstepCredit } from '../common/DevstepCredit';
import { RouteFallback } from '../ui/Skeleton';
import { useSidebarCollapsed } from './useSidebarCollapsed';
import { ShellSidebar } from './Sidebar';
import { ShellTopbar } from './Topbar';
import { BottomNav } from './BottomNav';
import { CommandPalette } from './CommandPalette';

function isTypingTarget(el: EventTarget | null) {
  if (!(el instanceof HTMLElement)) return false;
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName);
}

/** Shell do portal do personal: sidebar + topo + barra inferior (<900px) + paleta ⌘K. */
export function AppShell() {
  const { user, logout, subscription } = useAuth();
  const [collapsed, toggleCollapsed] = useSidebarCollapsed();
  const navigate = useNavigate();
  const [palette, setPalette] = useState<{ open: boolean; query: string }>({ open: false, query: '' });
  const [brand, setBrand] = useState<{ name: string; logo: string | null }>({ name: 'DragonCorp', logo: null });

  useEffect(() => {
    if (!user?.id || user.role !== 'TRAINER') return;
    let alive = true;
    apiClient
      .get(`/branding/${user.id}`)
      .then((res) => {
        if (!alive) return;
        const b = res.data?.branding ?? {};
        if (b.primaryColor && isValidHex(b.primaryColor)) {
          applyBrandTheme(b.primaryColor);
          localStorage.setItem('dragoncorp_brand_primary', b.primaryColor);
        }
        setBrand({ name: b.brandName || 'DragonCorp', logo: b.logoUrl || null });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [user?.id, user?.role]);

  // Configurações > Identidade avisa quando salva (nome/logo/cor) — o shell atualiza sem recarregar.
  useEffect(() => {
    const onBranding = (e: Event) => {
      const b = (e as CustomEvent<{ brandName?: string | null; logoUrl?: string | null }>).detail ?? {};
      setBrand({ name: b.brandName || 'DragonCorp', logo: b.logoUrl || null });
    };
    window.addEventListener('dc:branding', onBranding);
    return () => window.removeEventListener('dc:branding', onBranding);
  }, []);

  const openPalette = useCallback((query = '') => setPalette({ open: true, query }), []);
  const closePalette = useCallback(() => setPalette((p) => ({ ...p, open: false })), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPalette((p) => ({ open: !p.open, query: '' }));
        return;
      }
      if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey && !isTypingTarget(e.target)) {
        e.preventDefault();
        const target = document.querySelector<HTMLInputElement>('[data-page-search]');
        if (target) target.focus();
        else setPalette({ open: true, query: '' });
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const handleLogout = useCallback(async () => {
    await logout();
    navigate('/login');
  }, [logout, navigate]);

  const account = {
    name: user?.name ?? 'Personal',
    avatar: user?.avatar ?? null,
    plan: subscription ? (subscription.plan_id === 'pro' ? 'Plano Pro' : 'Plano Free') : 'Personal trainer',
  };

  return (
    <WorkspaceProvider>
      <ToastProvider>
        <a className="dc-skip" href="#conteudo">Pular para o conteúdo</a>
        <div className="dc-shell" data-collapsed={collapsed}>
          <ShellSidebar
            brandName={brand.name}
            logoUrl={brand.logo}
            collapsed={collapsed}
            onToggleCollapsed={toggleCollapsed}
            user={account}
            onLogout={handleLogout}
          />
          <div className="dc-main">
            <ShellTopbar brandName={brand.name} logoUrl={brand.logo} onOpenPalette={openPalette} />
            <main className="dc-content" id="conteudo" tabIndex={-1}>
              <ErrorBoundary>
                <Suspense fallback={<RouteFallback />}>
                  <Outlet />
                </Suspense>
              </ErrorBoundary>
            </main>
            <footer className="devstep-credit-wrap" style={{ padding: '0 16px 24px' }}>
              <DevstepCredit />
            </footer>
          </div>
          <BottomNav user={account} onLogout={handleLogout} />
          {palette.open ? <CommandPalette initialQuery={palette.query} onClose={closePalette} /> : null}
        </div>
      </ToastProvider>
    </WorkspaceProvider>
  );
}
