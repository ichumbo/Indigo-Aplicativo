import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

import { FinanceCharge, FinanceReminderSettings, planFinanceReminders } from "@/services/finance-logic";

/** Lembretes locais para o PERSONAL (vencimentos do dia e atrasados). Web = no-op. Nada vai ao aluno. */

const PREFIX = "dragoncorp_finance_";
const CHANNEL_ID = "reminders";
export const financeRemindersSupported = Platform.OS !== "web";

export async function ensureFinanceReminderPermission(): Promise<boolean> {
  if (!financeRemindersSupported) return false;
  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true;
    const asked = await Notifications.requestPermissionsAsync();
    return asked.granted;
  } catch {
    return false;
  }
}

async function cancelFinanceReminders() {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((n) => n.identifier.startsWith(PREFIX))
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
}

/** Reagenda do zero. Retorna quantos lembretes ficaram agendados. */
export async function syncFinanceReminders(
  trainerId: string,
  charges: FinanceCharge[],
  settings: FinanceReminderSettings,
): Promise<number> {
  if (!financeRemindersSupported) return 0;
  try {
    await cancelFinanceReminders();
    const items = planFinanceReminders(charges, settings, new Date());
    if (!items.length) return 0;
    const current = await Notifications.getPermissionsAsync();
    if (!current.granted) return 0;
    const channel = Platform.OS === "android" ? { channelId: CHANNEL_ID } : {};
    for (const item of items) {
      await Notifications.scheduleNotificationAsync({
        identifier: `${PREFIX}${item.key}`,
        content: { title: item.title, body: item.body, data: { url: "/trainer-finance", trainerId } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: item.date, ...channel },
      });
    }
    return items.length;
  } catch (err) {
    console.warn("Lembretes do financeiro:", err);
    return 0;
  }
}
