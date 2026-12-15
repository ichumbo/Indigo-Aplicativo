/**
 * Séries planejadas por série (reps, carga, descanso, RPE).
 * Formato do portal web: plannedSetDetails = [{ setNumber, reps, load, restSeconds, rpe }]
 * (valores podem vir como número ou string). Treinos antigos têm só valor único por exercício.
 * Módulo puro (sem imports do app) para ser testável via node --test.
 */

export type PlannedSetDetail = {
  id: string;
  setNumber: number;
  reps: string;
  load: string;
  restSeconds: number;
  rpe?: string;
  notes?: string;
};

type ExerciseLike = {
  id?: string;
  plannedSets?: number;
  plannedSetDetails?: unknown;
  plannedReps?: number;
  plannedRepsMin?: number;
  plannedRepsMax?: number;
  plannedLoad?: number;
  restSeconds?: number;
  durationSeconds?: number;
  distanceMeters?: number;
};

export type PlannedSetTarget = {
  reps: string;
  load: string;
  restSeconds?: number;
  rpe: string;
};

const text = (value: unknown): string => {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  if (typeof value === "string") return value.trim();
  return "";
};

const toNumber = (value: unknown): number | undefined => {
  if (value === null || value === undefined || value === "") return undefined;
  const n = typeof value === "number" ? value : Number(String(value).replace(",", "."));
  return Number.isFinite(n) ? n : undefined;
};

/** Converte o que vier do backend/storage em lista de séries tipada, ou undefined. */
export function normalizePlannedSetDetails(raw: unknown, idPrefix = "set"): PlannedSetDetail[] | undefined {
  let source: unknown = raw;
  if (typeof source === "string") {
    try {
      source = JSON.parse(source);
    } catch {
      return undefined;
    }
  }
  if (!Array.isArray(source) || source.length === 0) return undefined;

  const sets = source
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
    .map((item, index) => {
      const setNumber = toNumber(item.setNumber ?? item.set_number) ?? index + 1;
      const rest = toNumber(item.restSeconds ?? item.rest_seconds ?? item.rest);
      const rpe = text(item.rpe);
      const notes = text(item.notes);
      const detail: PlannedSetDetail = {
        id: text(item.id) || `${idPrefix}-${index + 1}`,
        setNumber,
        reps: text(item.reps),
        load: text(item.load),
        restSeconds: rest ?? 60,
      };
      if (rpe) detail.rpe = rpe;
      if (notes) detail.notes = notes;
      return detail;
    });
  return sets.length ? sets : undefined;
}

/** Alvo da série N (1-based), com fallback para valores únicos do exercício. */
export function getPlannedSetTarget(exercise: ExerciseLike, setIndex: number): PlannedSetTarget {
  const details = normalizePlannedSetDetails(exercise.plannedSetDetails);
  const planned = details?.[setIndex - 1];
  const fallbackReps = exercise.plannedRepsMin && exercise.plannedRepsMax
    ? `${exercise.plannedRepsMin}-${exercise.plannedRepsMax}`
    : exercise.plannedReps !== undefined && exercise.plannedReps !== null
      ? String(exercise.plannedReps)
      : "";
  const fallbackLoad = exercise.plannedLoad !== undefined && exercise.plannedLoad !== null ? String(exercise.plannedLoad) : "";
  return {
    reps: planned?.reps || fallbackReps,
    load: planned?.load || fallbackLoad,
    restSeconds: planned?.restSeconds ?? exercise.restSeconds,
    rpe: planned?.rpe || "",
  };
}

export function getPlannedSetCount(exercise: ExerciseLike): number {
  return normalizePlannedSetDetails(exercise.plannedSetDetails)?.length || exercise.plannedSets || 0;
}

const isNumericLoad = (load: string) => /^\d+([.,]\d+)?$/.test(load);

/** Ex.: "8 × 80 kg · RPE 8". unitLabel só é anexado a cargas numéricas. */
export function formatPlannedSetTarget(target: PlannedSetTarget, unitLabel = "kg"): string {
  const load = target.load && target.load !== "-"
    ? isNumericLoad(target.load) && unitLabel ? `${target.load} ${unitLabel}` : target.load
    : "";
  const main = [target.reps, load].filter(Boolean).join(" × ");
  return [main, target.rpe ? `RPE ${target.rpe}` : ""].filter(Boolean).join(" · ");
}
