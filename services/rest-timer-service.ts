// Lógica pura do cronômetro de descanso. Baseado em timestamps (endsAt),
// nunca em contagem por setInterval, para não perder tempo em segundo plano.

export const DEFAULT_REST_SECONDS = 90;
export const REST_ADJUST_STEP_SECONDS = 15;
export const MIN_REST_SECONDS = 5;
export const MAX_REST_SECONDS = 15 * 60;

export type RestTimerState = {
  startedAt: number;
  endsAt: number;
  durationMs: number;
};

export function resolveRestSeconds(...candidates: (number | undefined | null)[]): number {
  for (const value of candidates) {
    if (typeof value === "number" && Number.isFinite(value) && value > 0) {
      return Math.min(MAX_REST_SECONDS, Math.max(MIN_REST_SECONDS, Math.round(value)));
    }
  }
  return DEFAULT_REST_SECONDS;
}

export function startRestTimer(seconds: number, now: number): RestTimerState {
  const durationMs = resolveRestSeconds(seconds) * 1000;
  return { startedAt: now, endsAt: now + durationMs, durationMs };
}

export function getRemainingMs(timer: RestTimerState, now: number): number {
  return Math.max(0, timer.endsAt - now);
}

export function isRestFinished(timer: RestTimerState, now: number): boolean {
  return getRemainingMs(timer, now) <= 0;
}

/** Fração restante (1 = cheio, 0 = acabou). */
export function getRestProgress(timer: RestTimerState, now: number): number {
  if (timer.durationMs <= 0) return 0;
  return Math.min(1, Math.max(0, getRemainingMs(timer, now) / timer.durationMs));
}

/** Soma/subtrai segundos ao descanso restante; nunca fica negativo. */
export function adjustRestTimer(timer: RestTimerState, deltaSeconds: number, now: number): RestTimerState {
  const remaining = getRemainingMs(timer, now);
  const nextRemaining = Math.max(0, Math.min(MAX_REST_SECONDS * 1000, remaining + deltaSeconds * 1000));
  const durationMs = Math.max(nextRemaining, timer.durationMs + deltaSeconds * 1000, 1);
  return { startedAt: timer.startedAt, endsAt: now + nextRemaining, durationMs };
}

export function formatRestClock(ms: number): { minutes: string; seconds: string } {
  const total = Math.ceil(Math.max(0, ms) / 1000);
  return {
    minutes: String(Math.floor(total / 60)),
    seconds: String(total % 60).padStart(2, "0"),
  };
}
