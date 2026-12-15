// Conquistas e recordes do aluno: leitura local (AsyncStorage) + lógica pura em achievements-logic.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { dateKey } from "@/services/activity-calendar-service";
import { getStudentHomeDashboard } from "@/services/student-home-store";
import {
  type Achievement,
  type AchievementsSummary,
  type HydrationDay,
  type LoadSet,
  buildAchievements,
  unseenAchievements,
} from "@/services/achievements-logic";

export * from "@/services/achievements-logic";

const checkinKey = (studentId: string) => `@dragoncorp/student_checkin_history:${studentId}`;
const seenKey = (studentId: string) => `@dragoncorp/achievements_seen:${studentId}`;
const HYDRATION_KEY = "@dragoncorp/hydration_records_v2";

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

async function readHydration(): Promise<HydrationDay[]> {
  const map = await readJson<Record<string, Partial<HydrationDay>>>(HYDRATION_KEY, {});
  if (!map || typeof map !== "object") return [];
  return Object.entries(map).map(([date, r]) => ({
    date: r?.date ?? date,
    targetMl: Number(r?.targetMl) || 0,
    consumedMl: Number(r?.consumedMl) || 0,
  }));
}

/** Mesma regra de app/student-activity.tsx: check-ins + séries registradas + execuções concluídas. */
export async function loadAchievementsSummary(studentId: string): Promise<AchievementsSummary> {
  const [dashboard, checkins, hydration] = await Promise.all([
    getStudentHomeDashboard(studentId),
    readJson<unknown>(checkinKey(studentId), []),
    readHydration(),
  ]);
  const keys = new Set<string>(Array.isArray(checkins) ? checkins.filter((v): v is string => typeof v === "string") : []);
  const sets: LoadSet[] = [];
  dashboard.profile.executedSets?.forEach((set) => {
    const k = set.date?.split("T")[0];
    if (k) keys.add(k);
    sets.push({ exerciseName: set.exerciseName, load: set.executedLoad, unit: set.loadUnit, date: set.date });
  });
  dashboard.training?.executions?.forEach((execution) => {
    if (execution.status !== "completed") return;
    const when = execution.finishedAt ?? execution.startedAt;
    keys.add(dateKey(new Date(when)));
    execution.sets?.forEach((s) => {
      if (!s.completed) return;
      sets.push({ exerciseName: s.exerciseName, load: s.executedLoad, unit: s.loadUnit, date: s.recordedAt ?? when, warmup: s.warmup });
    });
  });
  return buildAchievements({ trainedKeys: [...keys], sets, hydration });
}

export async function getSeenAchievementIds(studentId: string): Promise<string[]> {
  const ids = await readJson<unknown>(seenKey(studentId), []);
  return Array.isArray(ids) ? ids.filter((v): v is string => typeof v === "string") : [];
}

export async function markAchievementsSeen(studentId: string, ids: string[]): Promise<void> {
  const current = await getSeenAchievementIds(studentId);
  const next = [...new Set([...current, ...ids])];
  if (next.length === current.length) return;
  await AsyncStorage.setItem(seenKey(studentId), JSON.stringify(next));
}

/** Conquistas desbloqueadas que o aluno ainda não viu (não marca como vistas). */
export async function checkNewAchievements(studentId: string): Promise<Achievement[]> {
  const [summary, seen] = await Promise.all([loadAchievementsSummary(studentId), getSeenAchievementIds(studentId)]);
  return unseenAchievements(summary.achievements, seen);
}
