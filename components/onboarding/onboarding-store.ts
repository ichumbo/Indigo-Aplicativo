import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { useSyncExternalStore, type ComponentRef } from "react";
import type { View } from "react-native";

import { MOBILE_TOURS } from "@/constants/onboarding-tours";
import { OnboardingController, toTourMetric, type OnboardingSnapshot } from "@/onboarding-engine";
import { createMobileOnboardingRemote, sendOnboardingMetric } from "@/services/onboarding-remote";

export type TourTargetNode = ComponentRef<typeof View>;

/** Token de sessão atual (o remoto só sincroniza com sessão de servidor). */
let currentAccessToken: string | null = null;
export function setOnboardingAccessToken(token: string | null) {
  currentAccessToken = token;
}

type CompletionListener = (tourId: string) => void;
const completionListeners = new Set<CompletionListener>();

export const onboarding = new OnboardingController({
  registry: MOBILE_TOURS,
  platform: "mobile",
  namespace: "@dragoncorp/onboarding/v1",
  appVersion: Constants.expoConfig?.version ?? "1.0.0",
  storage: {
    getItem: (key) => AsyncStorage.getItem(key),
    setItem: (key, value) => AsyncStorage.setItem(key, value),
  },
  remote: createMobileOnboardingRemote(() => currentAccessToken),
  onEvent: (event) => {
    if (event.name === "tour_completed") completionListeners.forEach((l) => l(event.tourId));
    const metric = toTourMetric(event, MOBILE_TOURS);
    if (metric) void sendOnboardingMetric(currentAccessToken, metric);
  },
});

export function onTourCompleted(listener: CompletionListener) {
  completionListeners.add(listener);
  return () => {
    completionListeners.delete(listener);
  };
}

export function useOnboarding(): OnboardingSnapshot {
  return useSyncExternalStore(onboarding.subscribe, onboarding.getSnapshot, onboarding.getSnapshot);
}

/** Avisa o motor que o usuário fez a ação real (ex.: tocou em "Novo treino"). */
export function notifyOnboarding(eventName: string) {
  onboarding.notify(eventName);
}

// ---------- registro de alvos reais (TourTarget) ----------
export type TargetRect = { x: number; y: number; width: number; height: number };

const targets = new Map<string, TourTargetNode>();
const targetListeners = new Set<() => void>();

export function registerTourTarget(id: string, view: TourTargetNode | null) {
  if (view) targets.set(id, view);
  else targets.delete(id);
  targetListeners.forEach((l) => l());
}

export function onTourTargetsChanged(listener: () => void) {
  targetListeners.add(listener);
  return () => {
    targetListeners.delete(listener);
  };
}

/** Mede o alvo em coordenadas da janela. null = não montado, oculto ou fora da tela. */
export function measureTourTarget(id: string): Promise<TargetRect | null> {
  const view = targets.get(id);
  if (!view || typeof view.measureInWindow !== "function") return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      view.measureInWindow((x: number, y: number, width: number, height: number) => {
        if (!width || !height || Number.isNaN(x) || Number.isNaN(y)) resolve(null);
        else resolve({ x, y, width, height });
      });
    } catch {
      resolve(null);
    }
  });
}

// ---------- bloqueio temporário (ex.: modal de boas-vindas aberto por cima) ----------
const blockers = new Set<string>();
const blockerListeners = new Set<() => void>();

/** Esconde o tutorial enquanto outra camada modal está aberta; ele reaparece no mesmo passo. */
export function setOnboardingBlocked(reason: string, blocked: boolean) {
  const had = blockers.has(reason);
  if (blocked === had) return;
  if (blocked) blockers.add(reason);
  else blockers.delete(reason);
  blockerListeners.forEach((l) => l());
}

const subscribeBlockers = (listener: () => void) => {
  blockerListeners.add(listener);
  return () => {
    blockerListeners.delete(listener);
  };
};
const getBlocked = () => blockers.size > 0;

export function useOnboardingBlocked(): boolean {
  return useSyncExternalStore(subscribeBlockers, getBlocked, getBlocked);
}

// ---------- rolagem até o alvo (ScrollView da tela registrado por chave de tela) ----------
type ScrollerLike = {
  scrollTo?: (opts: { x?: number; y?: number; animated?: boolean }) => void;
  getInnerViewRef?: () => unknown;
  getInnerViewNode?: () => unknown;
};
const scrollers = new Map<string, { current: unknown }>();

/** Registra o ScrollView de uma tela para o tutorial poder rolar até alvos fora da tela. */
export function registerTourScroller(screen: string, ref: { current: unknown }) {
  scrollers.set(screen, ref);
  return () => {
    if (scrollers.get(screen) === ref) scrollers.delete(screen);
  };
}

/**
 * Leva o alvo para a área visível. Web: scrollIntoView do nó DOM.
 * Nativo: mede o alvo relativo ao conteúdo do ScrollView da tela e rola.
 */
export function scrollTourTargetIntoView(id: string, screen: string | null, viewportHeight: number, animated: boolean): boolean {
  const target = targets.get(id) as unknown as {
    scrollIntoView?: (o: ScrollIntoViewOptions) => void;
    measureLayout?: (rel: unknown, ok: (x: number, y: number, w: number, h: number) => void, fail?: () => void) => void;
  } | undefined;
  if (!target) return false;
  if (typeof target.scrollIntoView === "function") {
    target.scrollIntoView({ block: "center", behavior: animated ? "smooth" : "auto" });
    return true;
  }
  const scroller = (screen ? scrollers.get(screen)?.current : null) as ScrollerLike | null | undefined;
  if (!scroller?.scrollTo || typeof target.measureLayout !== "function") return false;
  const inner = scroller.getInnerViewRef?.() ?? scroller.getInnerViewNode?.();
  if (!inner) return false;
  try {
    target.measureLayout(
      inner,
      (_x, y, _w, h) => {
        const offset = Math.max(0, y - Math.max(80, (viewportHeight - h) / 3));
        scroller.scrollTo?.({ y: offset, animated });
      },
      () => undefined
    );
    return true;
  } catch {
    return false;
  }
}

// ---------- sessão compartilhada entre hosts (abas e telas fora das abas) ----------
let attached: { key: string; count: number } | null = null;

/** Carrega o usuário uma vez e só descarrega quando o último host desmonta. */
export function attachOnboardingUser(user: { id: string; role: string; permissions?: string[] }) {
  const key = `${user.id}:${user.role}:${(user.permissions ?? []).join(",")}`;
  if (attached?.key === key) attached.count += 1;
  else {
    attached = { key, count: 1 };
    void onboarding.load(user);
  }
  return () => {
    if (!attached || attached.key !== key) return;
    attached.count -= 1;
    if (attached.count <= 0) {
      attached = null;
      void onboarding.unload();
    }
  };
}
