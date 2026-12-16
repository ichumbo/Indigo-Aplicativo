import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { OnboardingController, type OnboardingState, type RemoteSync } from '../../../../onboarding-engine';
import { OnboardingContext } from './context';
import { apiClient } from '../api/client';
import { WEB_TOURS } from './tours';
import { TourOverlay } from './TourOverlay';
import './onboarding.css';

const APP_VERSION = '1.0.0';

const remote: RemoteSync = {
  async pull() {
    try {
      const res = await apiClient.get('/onboarding/progress');
      const state = res.data?.state;
      return state && typeof state === 'object' ? (state as OnboardingState) : null;
    } catch {
      return null;
    }
  },
  async push(state) {
    try {
      await apiClient.put('/onboarding/progress', { state });
    } catch {
      /* offline ou backend antigo: fica no localStorage */
    }
  },
};

function createController() {
  return new OnboardingController({
    registry: WEB_TOURS,
    platform: 'web',
    namespace: 'dragoncorp_onboarding_v1',
    appVersion: APP_VERSION,
    storage: {
      getItem: async (key) => window.localStorage.getItem(key),
      setItem: async (key, value) => window.localStorage.setItem(key, value),
    },
    remote,
  });
}

/** Liga o motor à sessão e às rotas do portal. Montado dentro do AppShell. */
export function OnboardingProvider({ user, children }: { user: { id: string; role: string } | null; children: ReactNode }) {
  const [controller] = useState(createController);
  const { pathname } = useLocation();
  const snap = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const userId = user?.id;
  const role = user?.role;

  useEffect(() => {
    if (!userId || !role) return;
    void controller.load({ id: userId, role });
    return () => {
      void controller.unload();
    };
  }, [controller, userId, role]);

  // Rota nova: conta como ação real ("route:/alunos") e abre/retoma o tour da tela.
  useEffect(() => {
    if (!snap.ready) return;
    controller.notify(`route:${pathname}`);
    const t = window.setTimeout(() => controller.setScreen(pathname), 400);
    return () => window.clearTimeout(t);
  }, [controller, pathname, snap.ready]);

  // Aba em segundo plano / fechando: envia o progresso pendente.
  useEffect(() => {
    const flush = () => {
      if (document.visibilityState === 'hidden') void controller.flushRemote();
    };
    document.addEventListener('visibilitychange', flush);
    return () => document.removeEventListener('visibilitychange', flush);
  }, [controller]);

  return (
    <OnboardingContext.Provider value={controller}>
      {children}
      <TourOverlay />
    </OnboardingContext.Provider>
  );
}
