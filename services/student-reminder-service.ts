/**
 * Lembrete local do treino do aluno: dias da semana + horário, notificação semanal repetida.
 * Só local (sem push remoto). Permissão pedida apenas quando o aluno ativa.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

/** 0 = domingo ... 6 = sábado (igual Date.getDay) */
export type ReminderWeekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type WorkoutReminderPrefs = {
  enabled: boolean;
  days: ReminderWeekday[];
  hour: number;
  minute: number;
  scheduledIds: string[];
};

export const DEFAULT_REMINDER_PREFS: WorkoutReminderPrefs = {
  enabled: false,
  days: [1, 3, 5],
  hour: 18,
  minute: 0,
  scheduledIds: [],
};

export const WEEKDAY_LABELS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"] as const;

const REMINDER_CHANNEL = "reminders";

const MESSAGES = [
  "Hora do treino. Cada série de hoje te deixa mais perto do seu objetivo.",
  "Seu treino está te esperando. Bora manter a sequência?",
  "Constância vence intensidade. Partiu treinar?",
  "Seu personal montou o treino de hoje para você. Vamos nessa?",
];

export function reminderStorageKey(studentId: string) {
  return `@dragoncorp/student-workout-reminder/v1:${studentId}`;
}

export function isReminderSupported() {
  return Platform.OS !== "web";
}

export async function loadReminderPrefs(studentId: string): Promise<WorkoutReminderPrefs> {
  try {
    const raw = await AsyncStorage.getItem(reminderStorageKey(studentId));
    if (!raw) return { ...DEFAULT_REMINDER_PREFS };
    const parsed = JSON.parse(raw) as Partial<WorkoutReminderPrefs>;
    return { ...DEFAULT_REMINDER_PREFS, ...parsed };
  } catch {
    return { ...DEFAULT_REMINDER_PREFS };
  }
}

async function savePrefs(studentId: string, prefs: WorkoutReminderPrefs) {
  await AsyncStorage.setItem(reminderStorageKey(studentId), JSON.stringify(prefs));
}

export function formatReminderTime(hour: number, minute: number) {
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

async function cancelIds(ids: string[]) {
  await Promise.all(ids.map((id) => Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined)));
}

export type ApplyReminderResult =
  | { ok: true; prefs: WorkoutReminderPrefs }
  | { ok: false; reason: "unsupported" | "permission_denied" | "no_days"; prefs: WorkoutReminderPrefs };

/**
 * Salva a preferência e (re)agenda as notificações. Ao desativar, cancela tudo.
 */
export async function applyReminderPrefs(
  studentId: string,
  next: Omit<WorkoutReminderPrefs, "scheduledIds">,
): Promise<ApplyReminderResult> {
  const current = await loadReminderPrefs(studentId);
  const base: WorkoutReminderPrefs = { ...next, days: [...new Set(next.days)].sort() as ReminderWeekday[], scheduledIds: [] };

  if (!isReminderSupported()) {
    return { ok: false, reason: "unsupported", prefs: { ...current } };
  }

  await cancelIds(current.scheduledIds);

  if (!base.enabled) {
    await savePrefs(studentId, base);
    return { ok: true, prefs: base };
  }

  if (base.days.length === 0) {
    const off = { ...base, enabled: false };
    await savePrefs(studentId, off);
    return { ok: false, reason: "no_days", prefs: off };
  }

  let { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted") {
    ({ status } = await Notifications.requestPermissionsAsync());
  }
  if (status !== "granted") {
    const off = { ...base, enabled: false };
    await savePrefs(studentId, off);
    return { ok: false, reason: "permission_denied", prefs: off };
  }

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL, {
      name: "Lembretes",
      importance: Notifications.AndroidImportance.DEFAULT,
    }).catch(() => undefined);
  }

  const ids: string[] = [];
  for (const [index, day] of base.days.entries()) {
    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: "Lembrete de treino",
        body: MESSAGES[index % MESSAGES.length],
        data: { type: "workout_reminder", url: "/student" },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
        weekday: day + 1, // expo: 1 = domingo
        hour: base.hour,
        minute: base.minute,
        channelId: REMINDER_CHANNEL,
      },
    });
    ids.push(id);
  }

  const saved = { ...base, scheduledIds: ids };
  await savePrefs(studentId, saved);
  return { ok: true, prefs: saved };
}
