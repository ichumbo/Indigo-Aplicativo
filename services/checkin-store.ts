// Check-in semanal: persistência local (AsyncStorage), 1 registro por semana ISO por aluno.
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  type CheckinInput,
  type WeeklyCheckin,
  checkinWeekKey,
  summarizeStudentCheckins,
  upsertWeeklyCheckin,
} from "@/services/checkin-logic";

export * from "@/services/checkin-logic";

const key = (studentId: string) => `@dragoncorp/weekly_checkins_v1:${studentId}`;

export async function listWeeklyCheckins(studentId: string): Promise<WeeklyCheckin[]> {
  try {
    const raw = await AsyncStorage.getItem(key(studentId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as WeeklyCheckin[]) : [];
  } catch {
    return [];
  }
}

export async function getCurrentWeekCheckin(studentId: string, now = new Date()): Promise<WeeklyCheckin | undefined> {
  const week = checkinWeekKey(now);
  return (await listWeeklyCheckins(studentId)).find((c) => c.weekKey === week);
}

/** Cria ou edita o check-in da semana de referência. */
export async function saveWeeklyCheckin(studentId: string, input: Partial<CheckinInput>, now = new Date()): Promise<WeeklyCheckin> {
  const next = upsertWeeklyCheckin(await listWeeklyCheckins(studentId), studentId, input, now);
  await AsyncStorage.setItem(key(studentId), JSON.stringify(next));
  return next.find((c) => c.weekKey === checkinWeekKey(now)) as WeeklyCheckin;
}

export async function getStudentCheckinSummary(studentId: string) {
  return summarizeStudentCheckins(await listWeeklyCheckins(studentId));
}
