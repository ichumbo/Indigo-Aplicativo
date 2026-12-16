import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { useSyncExternalStore, type ComponentRef, useEffect, useRef } from "react";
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

// ---------- rolagem até o alvo (ScrollView/FlatList da tela registrado por chave de tela) ----------
type ScrollerLike = {
  scrollTo?: (opts: { x?: number; y?: number; animated?: boolean }) => void;
  scrollToOffset?: (opts: { offset: number; animated?: boolean }) => void;
  getNativeScrollRef?: () => unknown;
  getScrollResponder?: () => unknown;
  getInnerViewRef?: () => unknown;
  getInnerViewNode?: () => unknown;
};
type ScrollerEntry = { ref: { current: unknown }; horizontal: boolean };
const scrollers = new Map<string, ScrollerEntry[]>();

/**
 * Registra um ScrollView ou FlatList de uma tela para o tutorial poder rolar até
 * alvos fora da tela. Uma tela pode registrar vários (ex.: lista vertical +
 * carrossel horizontal de abas); tenta-se cada um até o alvo ser medido.
 */
export function registerTourScroller(screen: string, ref: { current: unknown }, options: { horizontal?: boolean } = {}) {
  const entry: ScrollerEntry = { ref, horizontal: Boolean(options.horizontal) };
  scrollers.set(screen, [...(scrollers.get(screen) ?? []), entry]);
  return () => {
    const rest = (scrollers.get(screen) ?? []).filter((item) => item !== entry);
    if (rest.length) scrollers.set(screen, rest);
    else scrollers.delete(screen);
  };
}

/** Exposto para testes: quantos roladores a tela tem registrados. */
export function countTourScrollers(screen: string): number {
  return scrollers.get(screen)?.length ?? 0;
}

function resolveScroller(raw: unknown): { scroll: (pos: number, horizontal: boolean, animated: boolean) => void; inner: unknown } | null {
  const scroller = raw as ScrollerLike | null | undefined;
  if (!scroller) return null;
  // FlatList/SectionList: rolagem por offset; o conteúdo interno vem do ScrollView nativo.
  if (typeof scroller.scrollToOffset === "function") {
    const native = (scroller.getNativeScrollRef?.() ?? scroller.getScrollResponder?.()) as ScrollerLike | null | undefined;
    const inner = native?.getInnerViewRef?.() ?? native?.getInnerViewNode?.();
    if (!inner) return null;
    return { inner, scroll: (pos, _h, animated) => scroller.scrollToOffset?.({ offset: pos, animated }) };
  }
  if (typeof scroller.scrollTo !== "function") return null;
  const inner = scroller.getInnerViewRef?.() ?? scroller.getInnerViewNode?.();
  if (!inner) return null;
  return {
    inner,
    scroll: (pos, horizontal, animated) => scroller.scrollTo?.(horizontal ? { x: pos, animated } : { y: pos, animated }),
  };
}

/**
 * Leva o alvo para a área visível. Web: scrollIntoView do nó DOM.
 * Nativo: mede o alvo relativo ao conteúdo de cada rolador registrado da tela e rola.
 */
export function scrollTourTargetIntoView(
  id: string,
  screen: string | null,
  viewportHeight: number,
  animated: boolean,
  viewportWidth = 390
): boolean {
  const target = targets.get(id) as unknown as {
    scrollIntoView?: (o: ScrollIntoViewOptions) => void;
    measureLayout?: (rel: unknown, ok: (x: number, y: number, w: number, h: number) => void, fail?: () => void) => void;
  } | undefined;
  if (!target) return false;
  if (typeof target.scrollIntoView === "function") {
    target.scrollIntoView({ block: "center", inline: "center", behavior: animated ? "smooth" : "auto" });
    return true;
  }
  if (typeof target.measureLayout !== "function" || !screen) return false;
  let any = false;
  for (const entry of scrollers.get(screen) ?? []) {
    const resolved = resolveScroller(entry.ref.current);
    if (!resolved) continue;
    try {
      target.measureLayout(
        resolved.inner,
        (x, y, w, h) => {
          const offset = entry.horizontal
            ? Math.max(0, x - Math.max(16, (viewportWidth - w) / 2))
            : Math.max(0, y - Math.max(80, (viewportHeight - h) / 3));
          resolved.scroll(offset, entry.horizontal, animated);
        },
        // Alvo fora deste rolador: o measureLayout falha e tentamos o próximo.
        () => undefined
      );
      any = true;
    } catch {
      // segue para o próximo rolador
    }
  }
  return any;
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

/** Cria a ref do ScrollView/FlatList e registra para o tutorial rolar até alvos fora da tela. */
export function useTourScroller<T = unknown>(screen: string, options: { horizontal?: boolean } = {}) {
  const ref = useRef<T | null>(null);
  const horizontal = Boolean(options.horizontal);
  useEffect(() => registerTourScroller(screen, ref, { horizontal }), [screen, horizontal]);
  return ref;
}
