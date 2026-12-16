import { createContext, useContext, useSyncExternalStore } from 'react';
import type { OnboardingController, OnboardingSnapshot } from '../../../../onboarding-engine';

export const OnboardingContext = createContext<OnboardingController | null>(null);

export function useOnboardingController(): OnboardingController {
  const c = useContext(OnboardingContext);
  if (!c) throw new Error('OnboardingProvider ausente');
  return c;
}

export function useOnboardingSnapshot(): OnboardingSnapshot {
  const c = useOnboardingController();
  return useSyncExternalStore(c.subscribe, c.getSnapshot, c.getSnapshot);
}

/** Primeiro elemento visível entre as chaves "a|b" de data-tour. */
export function findTourElement(target: string): HTMLElement | null {
  for (const key of target.split('|')) {
    const nodes = document.querySelectorAll<HTMLElement>(`[data-tour="${CSS.escape(key.trim())}"]`);
    for (const node of nodes) {
      const r = node.getBoundingClientRect();
      // fora da tela na horizontal (gaveta fechada) não conta
      const onScreen = r.right > 0 && r.left < window.innerWidth;
      if (r.width > 0 && r.height > 0 && onScreen && getComputedStyle(node).visibility !== 'hidden') return node;
    }
  }
  return null;
}
