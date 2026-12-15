import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { Linking, Platform } from "react-native";

import {
  ClockTime,
  assessmentReminderDate,
  computeWaterTimes,
  formatClock,
  planWeekdays,
} from "@/services/weekly-summary-service";

/** Lembretes locais do aluno (treino, água, avaliação). No web tudo vira no-op. */

export type ReminderPrefs = {
  workout: { enabled: boolean; time: ClockTime };
  water: { enabled: boolean; start: ClockTime; end: ClockTime; intervalHours: number };
  assessment: { enabled: boolean; time: ClockTime };
};

export type ReminderContext = {
  /** Dias do plano ("Segunda", "Terca"...). Vazio = todos os dias. */
  planDays?: string[];
  /** Data da próxima avaliação (ISO ou YYYY-MM-DD). */
  nextAssessmentAt?: string | null;
};

export type PermissionResult = "granted" | "denied" | "unsupported";

export const DEFAULT_REMINDER_PREFS: ReminderPrefs = {
  workout: { enabled: false, time: { hour: 18, minute: 0 } },
  water: { enabled: false, start: { hour: 8, minute: 0 }, end: { hour: 20, minute: 0 }, intervalHours: 2 },
  assessment: { enabled: false, time: { hour: 9, minute: 0 } },
};

const ID_PREFIX = "dragoncorp_student_reminder_";
const CHANNEL_ID = "reminders";

export const remindersSupported = Platform.OS !== "web";

const storageKey = (studentId: string) => `@dragoncorp/reminders:${studentId}`;

export async function loadReminderPrefs(studentId: string): Promise<{ prefs: ReminderPrefs; stored: boolean }> {
  try {
    const raw = await AsyncStorage.getItem(storageKey(studentId));
    if (!raw) return { prefs: DEFAULT_REMINDER_PREFS, stored: false };
    const parsed = JSON.parse(raw) as Partial<ReminderPrefs>;
    return {
      prefs: {
        workout: { ...DEFAULT_REMINDER_PREFS.workout, ...parsed.workout },
        water: { ...DEFAULT_REMINDER_PREFS.water, ...parsed.water },
        assessment: { ...DEFAULT_REMINDER_PREFS.assessment, ...parsed.assessment },
      },
      stored: true,
    };
  } catch {
    return { prefs: DEFAULT_REMINDER_PREFS, stored: false };
  }
}

export async function saveReminderPrefs(studentId: string, prefs: ReminderPrefs): Promise<void> {
  await AsyncStorage.setItem(storageKey(studentId), JSON.stringify(prefs));
}

export async function ensureReminderPermission(): Promise<PermissionResult> {
  if (!remindersSupported) return "unsupported";
  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.granted || current.status === "granted") return "granted";
    if (!current.canAskAgain && current.status !== "undetermined") return "denied";
    const asked = await Notifications.requestPermissionsAsync({
      ios: { allowAlert: true, allowBadge: false, allowSound: true },
    });
    if (asked.granted || asked.status === "granted") {
      await ensureChannel();
      return "granted";
    }
    return "denied";
  } catch {
    return "denied";
  }
}

export async function hasReminderPermission(): Promise<boolean> {
  if (!remindersSupported) return false;
  try {
    const current = await Notifications.getPermissionsAsync();
    return Boolean(current.granted || current.status === "granted");
  } catch {
    return false;
  }
}

export function openNotificationSettings(): void {
  void Linking.openSettings().catch(() => undefined);
}

async function ensureChannel() {
  if (Platform.OS !== "android") return;
  try {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: "Lembretes",
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  } catch {
    // canal já existe ou indisponível
  }
}

export async function cancelStudentReminders(): Promise<void> {
  if (!remindersSupported) return;
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      scheduled
        .filter((n) => n.identifier.startsWith(ID_PREFIX))
        .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier))
    );
  } catch {
    // ignora
  }
}

async function schedule(id: string, title: string, body: string, trigger: Notifications.NotificationTriggerInput) {
  await Notifications.scheduleNotificationAsync({
    identifier: `${ID_PREFIX}${id}`,
    content: { title, body, sound: true, data: { kind: "student-reminder", id } },
    trigger,
  });
}

/** Cancela tudo e agenda de novo conforme as preferências. Retorna quantos foram agendados. */
export async function applyReminders(prefs: ReminderPrefs, ctx: ReminderContext = {}): Promise<number> {
  if (!remindersSupported) return 0;
  await cancelStudentReminders();
  if (!(await hasReminderPermission())) return 0;
  await ensureChannel();
  const channel = Platform.OS === "android" ? { channelId: CHANNEL_ID } : {};
  let count = 0;

  try {
    if (prefs.workout.enabled) {
      const { hour, minute } = prefs.workout.time;
      const days = planWeekdays(ctx.planDays ?? []);
      const title = "Hora do treino";
      const body = "Seu treino de hoje está esperando. Bora?";
      if (days.length === 0) {
        await schedule("workout_daily", title, body, {
          type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute, ...channel,
        });
        count++;
      } else {
        for (const weekday of days) {
          await schedule(`workout_${weekday}`, title, body, {
            type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday, hour, minute, ...channel,
          });
          count++;
        }
      }
    }

    if (prefs.water.enabled) {
      const times = computeWaterTimes(prefs.water.start, prefs.water.end, prefs.water.intervalHours);
      for (const t of times) {
        await schedule(`water_${formatClock(t).replace(":", "")}`, "Beba água", "Um copo agora ajuda a bater sua meta do dia.", {
          type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: t.hour, minute: t.minute, ...channel,
        });
        count++;
      }
    }

    if (prefs.assessment.enabled) {
      const when = assessmentReminderDate(ctx.nextAssessmentAt, prefs.assessment.time, new Date());
      if (when) {
        await schedule("assessment", "Avaliação amanhã", "Sua avaliação física é amanhã. Durma bem e venha hidratado.", {
          type: Notifications.SchedulableTriggerInputTypes.DATE, date: when, ...channel,
        });
        count++;
      }
    }
  } catch (error) {
    console.warn("[Lembretes] Falha ao agendar:", error);
  }
  return count;
}

export async function sendTestReminder(): Promise<boolean> {
  if (!remindersSupported) return false;
  try {
    await ensureChannel();
    await Notifications.scheduleNotificationAsync({
      identifier: `${ID_PREFIX}test`,
      content: { title: "Lembrete de teste", body: "É assim que seus lembretes vão aparecer.", sound: true },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 3,
        ...(Platform.OS === "android" ? { channelId: CHANNEL_ID } : {}),
      },
    });
    return true;
  } catch {
    return false;
  }
}

/** Reagenda a partir das preferências salvas (chamado ao abrir o app do aluno). */
export async function rescheduleStoredReminders(studentId: string, ctx: ReminderContext): Promise<void> {
  if (!remindersSupported) return;
  const { prefs, stored } = await loadReminderPrefs(studentId);
  if (!stored) return;
  await applyReminders(prefs, ctx);
}
