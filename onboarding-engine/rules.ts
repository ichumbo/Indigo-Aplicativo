import type {
  OnboardingEvent,
  OnboardingState,
  OnboardingUser,
  TourDefinition,
  TourPlatform,
  TourProgress,
  TourStatus,
} from "./types";

export function createEmptyState(userId: string, now = Date.now()): OnboardingState {
  return { schema: 1, userId, tours: {}, updatedAt: now };
}

/** Só tours da plataforma e do perfil/permissões do usuário. Nunca mostra o que ele não acessa. */
export function filterToursForUser(
  registry: readonly TourDefinition[],
  user: OnboardingUser,
  platform: TourPlatform
): TourDefinition[] {
  const perms = new Set(user.permissions ?? []);
  const allows = (required?: string[]) => perms.has("*") || (required ?? []).every((p) => perms.has(p));
  return registry
    .filter((tour) => tour.platforms.includes(platform))
    .filter((tour) => tour.roles.length === 0 || tour.roles.includes(user.role))
    .filter((tour) => allows(tour.permissions))
    .map((tour) => (tour.steps.every((s) => allows(s.permissions)) ? tour : { ...tour, steps: tour.steps.filter((s) => allows(s.permissions)) }))
    .filter((tour) => tour.steps.length > 0)
    .slice()
    .sort((a, b) => (a.order ?? 100) - (b.order ?? 100));
}

/** Progresso efetivo: versão nova do tour invalida progresso antigo (vira pendente/novidade). */
export function getProgress(state: OnboardingState, tour: TourDefinition): TourProgress {
  const saved = state.tours[tour.id];
  if (!saved || saved.version < tour.version) {
    return { status: "not_started", stepIndex: 0, version: tour.version, updatedAt: saved?.updatedAt ?? 0 };
  }
  const maxIndex = Math.max(0, tour.steps.length - 1);
  return { ...saved, stepIndex: Math.min(Math.max(0, saved.stepIndex), maxIndex) };
}

export function isFinished(status: TourStatus): boolean {
  return status === "completed" || status === "skipped";
}

/** Tour com versão maior que a já concluída (conteúdo novo após atualização). */
export function isWhatsNew(state: OnboardingState, tour: TourDefinition): boolean {
  const saved = state.tours[tour.id];
  if (saved && saved.version < tour.version && isFinished(saved.status)) return true;
  if (!tour.whatsNewSince || !state.lastSeenAppVersion) return false;
  return compareVersions(tour.whatsNewSince, state.lastSeenAppVersion) > 0 && !isFinished(getProgress(state, tour).status);
}

/** Primeiro tour que deve abrir sozinho nesta tela (primeiro acesso ao módulo). */
export function findAutoStartTour(
  tours: readonly TourDefinition[],
  state: OnboardingState,
  screen: string
): TourDefinition | null {
  if (state.autoStartDisabled) return null;
  for (const tour of tours) {
    if (!tour.autoStart || tour.screen !== screen) continue;
    const progress = getProgress(state, tour);
    if (progress.status === "not_started" || progress.status === "in_progress") return tour;
  }
  return null;
}

export function withProgress(
  state: OnboardingState,
  tour: TourDefinition,
  status: TourStatus,
  stepIndex: number,
  now = Date.now()
): OnboardingState {
  return {
    ...state,
    tours: { ...state.tours, [tour.id]: { status, stepIndex, version: tour.version, updatedAt: now } },
    updatedAt: now,
  };
}

/** União por tour: vence o registro mais recente; versão maior sempre vence. */
export function mergeStates(local: OnboardingState, remote: OnboardingState | null | undefined): OnboardingState {
  if (!remote || remote.userId !== local.userId) return local;
  const tours: Record<string, TourProgress> = { ...local.tours };
  for (const [id, r] of Object.entries(remote.tours ?? {})) {
    const l = tours[id];
    if (!l || r.version > l.version || (r.version === l.version && r.updatedAt > l.updatedAt)) tours[id] = r;
  }
  const newer = remote.updatedAt > local.updatedAt ? remote : local;
  return {
    schema: 1,
    userId: local.userId,
    tours,
    lastSeenAppVersion: maxVersion(local.lastSeenAppVersion, remote.lastSeenAppVersion),
    autoStartDisabled: newer.autoStartDisabled,
    updatedAt: Math.max(local.updatedAt, remote.updatedAt),
  };
}

export function parseState(raw: string | null | undefined, userId: string): OnboardingState | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw);
    if (!data || data.schema !== 1 || data.userId !== userId || typeof data.tours !== "object") return null;
    return data as OnboardingState;
  } catch {
    return null;
  }
}

export function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

function maxVersion(a?: string, b?: string): string | undefined {
  if (!a) return b;
  if (!b) return a;
  return compareVersions(a, b) >= 0 ? a : b;
}

export interface TourSummaryItem {
  tour: TourDefinition;
  progress: TourProgress;
  whatsNew: boolean;
}

/** Dados da central de tutoriais. */
export function summarize(tours: readonly TourDefinition[], state: OnboardingState) {
  const items: TourSummaryItem[] = tours.map((tour) => ({
    tour,
    progress: getProgress(state, tour),
    whatsNew: isWhatsNew(state, tour),
  }));
  return {
    items,
    intro: items.find((i) => i.tour.isIntro) ?? null,
    interrupted: items.filter((i) => i.progress.status === "in_progress" || i.progress.status === "paused"),
    completed: items.filter((i) => isFinished(i.progress.status)),
    pending: items.filter((i) => i.progress.status === "not_started"),
    whatsNew: items.filter((i) => i.whatsNew),
    completionRate: items.length ? items.filter((i) => i.progress.status === "completed").length / items.length : 0,
  };
}

/** Eventos que viram métrica de produto (sem identificar o usuário). */
export const METRIC_EVENTS = ["tour_completed", "tour_skipped"] as const;
export type TourMetricName = (typeof METRIC_EVENTS)[number];

/**
 * Converte um evento do motor em métrica anônima: só o nome do evento e o id do
 * módulo do tour. Demais eventos (início, passo visto, pausa) não são enviados.
 */
export function toTourMetric(
  event: OnboardingEvent,
  registry: readonly TourDefinition[]
): { event: TourMetricName; module: string } | null {
  if (!(METRIC_EVENTS as readonly string[]).includes(event.name)) return null;
  const tour = registry.find((t) => t.id === event.tourId);
  if (!tour) return null;
  return { event: event.name as TourMetricName, module: tour.module };
}
