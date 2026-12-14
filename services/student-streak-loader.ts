import AsyncStorage from "@react-native-async-storage/async-storage";
import { getStudentHomeDashboard, StudentHomeDashboard } from "@/services/student-home-store";
import { calculateStreakSummary, StreakSummary, trainingDatesFromHistory } from "@/services/student-streak-service";

export function checkinHistoryKey(studentId: string) {
  return `@dragoncorp/student_checkin_history:${studentId}`;
}

export async function readCheckinHistory(studentId: string): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(checkinHistoryKey(studentId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

export function frequencyFromDashboard(dashboard: StudentHomeDashboard) {
  return dashboard.profile.followUp.plannedTrainingFrequency || dashboard.training.plan.frequencyPerWeek || 3;
}

export function summaryFromDashboard(
  dashboard: StudentHomeDashboard,
  checkinDateKeys: string[],
  options: { excludeExecutionId?: string; today?: Date } = {},
): StreakSummary {
  const executions = dashboard.training.executions.filter((e) => e.id !== options.excludeExecutionId);
  return calculateStreakSummary({
    dates: trainingDatesFromHistory({
      executions,
      executedSetDates: dashboard.profile.executedSets?.map((s) => s.date),
      checkinDateKeys,
    }),
    frequencyPerWeek: frequencyFromDashboard(dashboard),
    today: options.today,
  });
}

export async function loadStudentStreak(studentId: string) {
  const [dashboard, checkins] = await Promise.all([getStudentHomeDashboard(studentId), readCheckinHistory(studentId)]);
  return { dashboard, checkins, summary: summaryFromDashboard(dashboard, checkins) };
}

/** Registra atividade feita fora do app (ex.: corrida, aula) no dia informado. */
export async function addCheckin(studentId: string, dateKeyValue: string): Promise<string[]> {
  const current = await readCheckinHistory(studentId);
  if (current.includes(dateKeyValue)) return current;
  const next = [...current, dateKeyValue].sort();
  await AsyncStorage.setItem(checkinHistoryKey(studentId), JSON.stringify(next));
  return next;
}
