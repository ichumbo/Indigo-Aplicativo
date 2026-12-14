/**
 * Sequência de treinos, meta da semana, medalhas, volume e recordes do aluno.
 * Funções puras (sem AsyncStorage): recebem o histórico que a home já carrega.
 *
 * Regra da sequência (escolhida por ser a mais justa para quem treina 3-5x/semana):
 * - Conta DIAS COM TREINO seguidos, tolerando descanso planejado entre eles.
 * - Descanso tolerado = max(1, ceil(7 / frequênciaSemanal) - 1) dias seguidos sem treino.
 *   Ex.: 3x/semana tolera 2 dias de descanso; 4x ou mais tolera 1; 2x tolera 3.
 * - Se a pausa passar do tolerado, a sequência zera. Hoje ainda sem treino não quebra
 *   (o dia está em aberto).
 * - Um dia conta se houver treino concluído, série registrada ou check-in manual nesse dia.
 */
import type { TrainingExecution, TrainingExecutedSet } from "@/services/training-plan-store";

export type MedalId =
  | "first_workout"
  | "streak_3"
  | "streak_7"
  | "total_10"
  | "total_25"
  | "total_50"
  | "perfect_week";

export type Medal = {
  id: MedalId;
  title: string;
  description: string;
  icon: string;
  earned: boolean;
  /** data (yyyy-mm-dd) em que foi conquistada, se conhecida */
  earnedOn?: string;
};

export type StreakSummary = {
  currentStreak: number;
  bestStreak: number;
  totalTrainingDays: number;
  allowedRestDays: number;
  weeklyDone: number;
  weeklyTarget: number;
  weeklyPercent: number;
  trainedToday: boolean;
  medals: Medal[];
};

export type StreakInput = {
  /** datas ISO ou yyyy-mm-dd de treinos/check-ins */
  dates: (string | undefined | null)[];
  frequencyPerWeek?: number;
  today?: Date;
};

const MEDAL_DEFS: { id: MedalId; title: string; description: string; icon: string }[] = [
  { id: "first_workout", title: "Primeiro treino", description: "Concluiu o primeiro treino no app.", icon: "flag-outline" },
  { id: "streak_3", title: "3 seguidos", description: "Sequência de 3 treinos sem perder o ritmo.", icon: "flame-outline" },
  { id: "streak_7", title: "7 seguidos", description: "Sequência de 7 treinos sem perder o ritmo.", icon: "flame" },
  { id: "total_10", title: "10 treinos", description: "Somou 10 dias de treino.", icon: "barbell-outline" },
  { id: "total_25", title: "25 treinos", description: "Somou 25 dias de treino.", icon: "medal-outline" },
  { id: "total_50", title: "50 treinos", description: "Somou 50 dias de treino.", icon: "trophy-outline" },
  { id: "perfect_week", title: "Semana perfeita", description: "Bateu a meta de treinos de uma semana.", icon: "ribbon-outline" },
];

const DAY_MS = 86400000;

export function toDateKey(value: string | Date): string | null {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
  }
  const clean = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;
  const parsed = new Date(clean);
  return Number.isNaN(parsed.getTime()) ? null : toDateKey(parsed);
}

function keyToDayNumber(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
}

function dayNumberToKey(n: number) {
  const d = new Date(n * DAY_MS);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

/** Segunda-feira (número de dia) da semana do dia informado. */
function weekStart(dayNumber: number) {
  // 1970-01-01 (dia 0) foi quinta-feira
  const weekday = (dayNumber + 3) % 7; // 0 = segunda
  return dayNumber - weekday;
}

export function getAllowedRestDays(frequencyPerWeek?: number) {
  const freq = Math.min(7, Math.max(1, Math.round(frequencyPerWeek || 3)));
  return Math.max(1, Math.ceil(7 / freq) - 1);
}

export function collectTrainingDateKeys(dates: StreakInput["dates"]): string[] {
  const set = new Set<string>();
  dates.forEach((value) => {
    if (!value) return;
    const key = toDateKey(value);
    if (key) set.add(key);
  });
  return [...set].sort();
}

/** Datas de treino a partir de execuções concluídas, séries registradas e check-ins. */
export function trainingDatesFromHistory(input: {
  executions?: Pick<TrainingExecution, "status" | "startedAt" | "finishedAt">[];
  executedSetDates?: (string | undefined)[];
  checkinDateKeys?: string[];
}) {
  const dates: (string | undefined)[] = [];
  (input.executions ?? []).forEach((execution) => {
    if (execution.status === "completed") dates.push(execution.finishedAt || execution.startedAt);
  });
  dates.push(...(input.executedSetDates ?? []));
  dates.push(...(input.checkinDateKeys ?? []));
  return dates;
}

function buildChains(dayNumbers: number[], allowedRest: number) {
  const chains: { start: number; end: number; length: number }[] = [];
  dayNumbers.forEach((day) => {
    const last = chains[chains.length - 1];
    if (last && day - last.end - 1 <= allowedRest) {
      last.end = day;
      last.length += 1;
    } else {
      chains.push({ start: day, end: day, length: 1 });
    }
  });
  return chains;
}

export function calculateStreakSummary(input: StreakInput): StreakSummary {
  const today = input.today ?? new Date();
  const todayKey = toDateKey(today)!;
  const todayNum = keyToDayNumber(todayKey);
  const allowedRestDays = getAllowedRestDays(input.frequencyPerWeek);
  const weeklyTarget = Math.min(7, Math.max(1, Math.round(input.frequencyPerWeek || 3)));

  const keys = collectTrainingDateKeys(input.dates).filter((key) => keyToDayNumber(key) <= todayNum);
  const days = keys.map(keyToDayNumber);
  const chains = buildChains(days, allowedRestDays);
  const lastChain = chains[chains.length - 1];

  let currentStreak = 0;
  if (lastChain) {
    // dias sem treino antes de hoje (hoje em aberto não conta como descanso)
    const restSoFar = lastChain.end === todayNum ? 0 : todayNum - lastChain.end - 1;
    if (restSoFar <= allowedRestDays) currentStreak = lastChain.length;
  }
  const bestStreak = chains.reduce((best, chain) => Math.max(best, chain.length), 0);

  const thisWeek = weekStart(todayNum);
  const weeklyDone = days.filter((day) => day >= thisWeek && day < thisWeek + 7).length;
  const weeklyPercent = Math.min(100, Math.round((weeklyDone / weeklyTarget) * 100));

  const medals = calculateMedals(days, chains, weeklyTarget);

  return {
    currentStreak,
    bestStreak,
    totalTrainingDays: days.length,
    allowedRestDays,
    weeklyDone,
    weeklyTarget,
    weeklyPercent,
    trainedToday: days[days.length - 1] === todayNum,
    medals,
  };
}

function calculateMedals(days: number[], chains: ReturnType<typeof buildChains>, weeklyTarget: number): Medal[] {
  const earnedOn = new Map<MedalId, string>();
  const nth = (n: number) => (days.length >= n ? dayNumberToKey(days[n - 1]) : undefined);
  const set = (id: MedalId, key?: string) => {
    if (key) earnedOn.set(id, key);
  };

  set("first_workout", nth(1));
  set("total_10", nth(10));
  set("total_25", nth(25));
  set("total_50", nth(50));

  for (const target of [3, 7] as const) {
    let found: string | undefined;
    for (const chain of chains) {
      if (chain.length >= target) {
        const chainDays = days.filter((d) => d >= chain.start && d <= chain.end);
        found = dayNumberToKey(chainDays[target - 1]);
        break;
      }
    }
    set(target === 3 ? "streak_3" : "streak_7", found);
  }

  const perWeek = new Map<number, number[]>();
  days.forEach((day) => {
    const week = weekStart(day);
    perWeek.set(week, [...(perWeek.get(week) ?? []), day]);
  });
  const perfect = [...perWeek.entries()].sort((a, b) => a[0] - b[0]).find(([, list]) => list.length >= weeklyTarget);
  if (perfect) set("perfect_week", dayNumberToKey(perfect[1][weeklyTarget - 1]));

  return MEDAL_DEFS.map((def) => ({ ...def, earned: earnedOn.has(def.id), earnedOn: earnedOn.get(def.id) }));
}

/** Medalhas conquistadas entre o resumo anterior e o novo. */
export function diffNewMedals(before: StreakSummary, after: StreakSummary): Medal[] {
  const had = new Set(before.medals.filter((m) => m.earned).map((m) => m.id));
  return after.medals.filter((m) => m.earned && !had.has(m.id));
}

/** Últimas medalhas conquistadas (mais recentes primeiro). */
export function latestMedals(summary: StreakSummary, limit = 3): Medal[] {
  return summary.medals
    .filter((m) => m.earned)
    .sort((a, b) => (b.earnedOn ?? "").localeCompare(a.earnedOn ?? ""))
    .slice(0, limit);
}

// ---------- Volume e recordes ----------

type SetLike = Pick<
  TrainingExecutedSet,
  "exerciseId" | "exerciseName" | "executedLoad" | "executedReps" | "loadUnit" | "completed" | "warmup"
>;

function loadInKg(set: SetLike) {
  if (typeof set.executedLoad !== "number" || set.executedLoad <= 0) return null;
  if (set.loadUnit === "kg") return set.executedLoad;
  if (set.loadUnit === "lb") return set.executedLoad * 0.45359237;
  return null;
}

/** Volume total em kg (séries concluídas, sem aquecimento): soma de reps x carga. */
export function calculateWorkoutVolume(sets: SetLike[]) {
  const total = sets.reduce((sum, set) => {
    if (!set.completed || set.warmup) return sum;
    const kg = loadInKg(set);
    if (kg === null || typeof set.executedReps !== "number" || set.executedReps <= 0) return sum;
    return sum + kg * set.executedReps;
  }, 0);
  return Math.round(total);
}

export type PersonalRecord = {
  exerciseId: string;
  exerciseName: string;
  previousBestKg: number;
  newBestKg: number;
};

/**
 * Recorde = maior carga (kg) de uma série concluída maior que a melhor carga já registrada
 * no mesmo exercício. Sem histórico anterior do exercício não conta como recorde.
 */
export function detectPersonalRecords(currentSets: SetLike[], previousSets: SetLike[]): PersonalRecord[] {
  const bestBefore = new Map<string, number>();
  previousSets.forEach((set) => {
    if (!set.completed || set.warmup) return;
    const kg = loadInKg(set);
    if (kg === null) return;
    bestBefore.set(set.exerciseId, Math.max(bestBefore.get(set.exerciseId) ?? 0, kg));
  });

  const bestNow = new Map<string, { kg: number; name: string }>();
  currentSets.forEach((set) => {
    if (!set.completed || set.warmup) return;
    const kg = loadInKg(set);
    if (kg === null) return;
    const prev = bestNow.get(set.exerciseId);
    if (!prev || kg > prev.kg) bestNow.set(set.exerciseId, { kg, name: set.exerciseName });
  });

  const records: PersonalRecord[] = [];
  bestNow.forEach((now, exerciseId) => {
    const before = bestBefore.get(exerciseId);
    if (before !== undefined && now.kg > before) {
      records.push({
        exerciseId,
        exerciseName: now.name,
        previousBestKg: Math.round(before * 10) / 10,
        newBestKg: Math.round(now.kg * 10) / 10,
      });
    }
  });
  return records;
}

export function formatDuration(minutes?: number) {
  const total = Math.max(0, Math.round(minutes ?? 0));
  if (total < 60) return `${total} min`;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m ? `${h}h ${m}min` : `${h}h`;
}

export function buildWorkoutShareText(input: {
  workoutName: string;
  durationMinutes?: number;
  volumeKg: number;
  records: PersonalRecord[];
  streak: number;
  newMedals: Medal[];
}) {
  const lines = [`Treino concluído: ${input.workoutName}`, "", `Tempo: ${formatDuration(input.durationMinutes)}`];
  if (input.volumeKg > 0) lines.push(`Volume: ${input.volumeKg.toLocaleString("pt-BR")} kg levantados`);
  if (input.streak > 0) lines.push(`Sequência: ${input.streak} ${input.streak === 1 ? "treino" : "treinos seguidos"}`);
  if (input.records.length) {
    lines.push("", "Recordes pessoais:");
    input.records.forEach((r) => lines.push(`- ${r.exerciseName}: ${r.newBestKg} kg (antes ${r.previousBestKg} kg)`));
  }
  if (input.newMedals.length) {
    lines.push("", `Nova medalha: ${input.newMedals.map((m) => m.title).join(", ")}`);
  }
  lines.push("", "Treino acompanhado pelo app DragonCorp.");
  return lines.join("\n");
}
