// Conquistas e recordes: lógica pura (sem React Native) para facilitar testes.
import { dateKey, weekStart, weeksInARow } from "./activity-calendar-service";

export type AchievementIcon = "trophy" | "medal" | "flame" | "barbell" | "ribbon" | "water" | "star" | "calendar";

export type Achievement = {
  id: string;
  title: string;
  description: string;
  icon: AchievementIcon;
  group: "semanas" | "treinos" | "recordes" | "hidratacao";
  unlocked: boolean;
  unlockedAt?: string; // AAAA-MM-DD
  progress: number;
  target: number;
};

export type LoadSet = {
  exerciseName: string;
  load?: number;
  unit?: string;
  date: string; // ISO ou AAAA-MM-DD
  warmup?: boolean;
};

export type PersonalRecord = {
  exerciseName: string;
  load: number;
  unit: string;
  date: string; // AAAA-MM-DD
};

export type HydrationDay = { date: string; targetMl: number; consumedMl: number };

export type AchievementInput = {
  trainedKeys: string[];
  sets: LoadSet[];
  hydration: HydrationDay[];
};

const WEEK_MILESTONES = [4, 8, 12, 24];
const WORKOUT_MILESTONES = [10, 25, 50, 100];
const RECORD_MILESTONES = [1, 5, 10];
const HYDRATION_STREAK = 7;

function parseKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function toKey(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value.slice(0, 10) : dateKey(d);
}

/** Para cada tamanho de sequência de semanas, o primeiro dia treinado da semana em que ele foi atingido. */
export function weekStreakMilestoneDates(trainedKeys: string[]): { best: number; reachedAt: Map<number, string> } {
  const firstDayByWeek = new Map<string, string>();
  [...new Set(trainedKeys)].sort().forEach((k) => {
    const wk = dateKey(weekStart(parseKey(k)));
    if (!firstDayByWeek.has(wk)) firstDayByWeek.set(wk, k);
  });
  const weeks = [...firstDayByWeek.keys()].sort();
  const reachedAt = new Map<number, string>();
  let run = 0;
  let best = 0;
  let prev: Date | null = null;
  for (const wk of weeks) {
    const d = parseKey(wk);
    const contiguous = prev && Math.round((d.getTime() - prev.getTime()) / (7 * 86400000)) === 1;
    run = contiguous ? run + 1 : 1;
    prev = d;
    if (run > best) {
      best = run;
      if (!reachedAt.has(run)) reachedAt.set(run, firstDayByWeek.get(wk)!);
    }
  }
  return { best, reachedAt };
}

/** Maior carga por exercício (ignora aquecimento, carga vazia e unidades sem peso). Empate mantém a data mais antiga. */
export function computePersonalRecords(sets: LoadSet[]): PersonalRecord[] {
  const map = new Map<string, PersonalRecord>();
  for (const s of sets) {
    if (s.warmup || !s.load || s.load <= 0) continue;
    const unit = s.unit ?? "kg";
    if (unit !== "kg" && unit !== "lb") continue;
    const name = s.exerciseName?.trim();
    if (!name) continue;
    const id = name.toLowerCase();
    const date = toKey(s.date);
    const cur = map.get(id);
    if (!cur || s.load > cur.load || (s.load === cur.load && date < cur.date)) {
      map.set(id, { exerciseName: name, load: s.load, unit, date });
    }
  }
  return [...map.values()].sort((a, b) => b.load - a.load || a.exerciseName.localeCompare(b.exerciseName));
}

/** Maior sequência de dias seguidos com meta de água batida e o dia em que chegou a `target`. */
export function hydrationStreak(days: HydrationDay[], target = HYDRATION_STREAK): { best: number; reachedAt?: string } {
  const hit = [...new Set(days.filter((d) => d.targetMl > 0 && d.consumedMl >= d.targetMl).map((d) => d.date))].sort();
  let run = 0;
  let best = 0;
  let reachedAt: string | undefined;
  let prev: Date | null = null;
  for (const key of hit) {
    const d = parseKey(key);
    run = prev && Math.round((d.getTime() - prev.getTime()) / 86400000) === 1 ? run + 1 : 1;
    prev = d;
    best = Math.max(best, run);
    if (run === target && !reachedAt) reachedAt = key;
  }
  return { best, reachedAt };
}

/** Data em que o N-ésimo recorde (exercício distinto) apareceu. */
function nthRecordDate(records: PersonalRecord[], n: number): string | undefined {
  const dates = records.map((r) => r.date).sort();
  return dates[n - 1];
}

export function buildAchievements(input: AchievementInput, today = new Date()) {
  const trained = [...new Set(input.trainedKeys)].sort();
  const currentWeeks = weeksInARow(trained, today);
  const { best: bestWeeks, reachedAt } = weekStreakMilestoneDates(trained);
  const records = computePersonalRecords(input.sets);
  const hydra = hydrationStreak(input.hydration);
  const list: Achievement[] = [];

  list.push({
    id: "first-workout",
    title: "Primeiro treino",
    description: "Registre seu primeiro dia de treino.",
    icon: "star",
    group: "treinos",
    unlocked: trained.length >= 1,
    unlockedAt: trained[0],
    progress: Math.min(trained.length, 1),
    target: 1,
  });

  WEEK_MILESTONES.forEach((n) => {
    list.push({
      id: `weeks-${n}`,
      title: `${n} semanas seguidas`,
      description: `Treine pelo menos uma vez por semana durante ${n} semanas sem pausa.`,
      icon: n >= 12 ? "flame" : "calendar",
      group: "semanas",
      unlocked: bestWeeks >= n,
      unlockedAt: bestWeeks >= n ? reachedAt.get(n) : undefined,
      progress: Math.min(Math.max(bestWeeks, currentWeeks), n),
      target: n,
    });
  });

  WORKOUT_MILESTONES.forEach((n) => {
    list.push({
      id: `workouts-${n}`,
      title: `${n} treinos`,
      description: `Complete ${n} dias de treino no total.`,
      icon: n >= 50 ? "trophy" : "medal",
      group: "treinos",
      unlocked: trained.length >= n,
      unlockedAt: trained[n - 1],
      progress: Math.min(trained.length, n),
      target: n,
    });
  });

  RECORD_MILESTONES.forEach((n) => {
    list.push({
      id: `records-${n}`,
      title: n === 1 ? "Primeiro recorde" : `${n} recordes`,
      description: n === 1 ? "Registre carga em um exercício e marque seu primeiro recorde." : `Tenha recorde de carga em ${n} exercícios diferentes.`,
      icon: n === 1 ? "barbell" : "ribbon",
      group: "recordes",
      unlocked: records.length >= n,
      unlockedAt: nthRecordDate(records, n),
      progress: Math.min(records.length, n),
      target: n,
    });
  });

  list.push({
    id: "hydration-7",
    title: "Hidratação em dia",
    description: "Bata a meta de água 7 dias seguidos.",
    icon: "water",
    group: "hidratacao",
    unlocked: hydra.best >= HYDRATION_STREAK,
    unlockedAt: hydra.reachedAt,
    progress: Math.min(hydra.best, HYDRATION_STREAK),
    target: HYDRATION_STREAK,
  });

  return {
    achievements: list,
    records,
    currentWeeks,
    bestWeeks,
    totalWorkouts: trained.length,
    unlockedCount: list.filter((a) => a.unlocked).length,
  };
}

export type AchievementsSummary = ReturnType<typeof buildAchievements>;

/** Recorde "novo" quando batido nos últimos 7 dias. */
export function isRecentRecord(record: PersonalRecord, today = new Date(), days = 7): boolean {
  const diff = (parseKey(dateKey(today)).getTime() - parseKey(record.date).getTime()) / 86400000;
  return diff >= 0 && diff < days;
}

export function unseenAchievements(achievements: Achievement[], seenIds: string[]): Achievement[] {
  const seen = new Set(seenIds);
  return achievements.filter((a) => a.unlocked && !seen.has(a.id));
}
