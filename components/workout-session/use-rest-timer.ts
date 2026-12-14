import * as Haptics from "expo-haptics";
import * as Notifications from "expo-notifications";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Platform, Vibration } from "react-native";
import {
  adjustRestTimer,
  getRemainingMs,
  RestTimerState,
  startRestTimer,
} from "@/services/rest-timer-service";

/**
 * Cronômetro de descanso baseado em timestamps.
 * - tick só para re-render (250 ms); o tempo vem de Date.now() vs endsAt.
 * - Ao ir para segundo plano agenda notificação local no endsAt; ao voltar, cancela.
 * - Ao terminar em primeiro plano: haptic + vibração.
 */
export function useRestTimer(nextLabel?: string) {
  const [timer, setTimer] = useState<RestTimerState | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const notificationId = useRef<string | null>(null);
  const timerRef = useRef<RestTimerState | null>(null);
  const labelRef = useRef(nextLabel);
  labelRef.current = nextLabel;
  timerRef.current = timer;

  const cancelNotification = useCallback(async () => {
    const id = notificationId.current;
    notificationId.current = null;
    if (!id || Platform.OS === "web") return;
    try {
      await Notifications.cancelScheduledNotificationAsync(id);
    } catch {
      // sem permissão ou módulo indisponível: ignora
    }
  }, []);

  const scheduleNotification = useCallback(async (state: RestTimerState) => {
    if (Platform.OS === "web") return;
    await cancelNotification();
    const seconds = Math.ceil(getRemainingMs(state, Date.now()) / 1000);
    if (seconds < 1) return;
    try {
      const permission = await Notifications.getPermissionsAsync();
      if (!permission.granted) return;
      notificationId.current = await Notifications.scheduleNotificationAsync({
        content: {
          title: "Descanso encerrado",
          body: labelRef.current ? `Próxima: ${labelRef.current}` : "Hora da próxima série.",
          sound: true,
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds, repeats: false },
      });
    } catch {
      notificationId.current = null;
    }
  }, [cancelNotification]);

  const stop = useCallback(() => {
    setTimer(null);
    void cancelNotification();
  }, [cancelNotification]);

  const start = useCallback((seconds: number) => {
    void cancelNotification();
    const current = Date.now();
    setNow(current);
    setTimer(startRestTimer(seconds, current));
  }, [cancelNotification]);

  const adjust = useCallback((deltaSeconds: number) => {
    setTimer((current) => (current ? adjustRestTimer(current, deltaSeconds, Date.now()) : current));
  }, []);

  // Re-render periódico enquanto há descanso ativo.
  useEffect(() => {
    if (!timer) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [timer]);

  // Fim do descanso em primeiro plano.
  useEffect(() => {
    if (!timer || getRemainingMs(timer, now) > 0) return;
    setTimer(null);
    void cancelNotification();
    if (Platform.OS !== "web") {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      Vibration.vibrate([0, 250, 120, 250]);
    }
  }, [timer, now, cancelNotification]);

  // Segundo plano: agenda; volta ao app: cancela e recalcula.
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      const current = timerRef.current;
      if (state === "active") {
        void cancelNotification();
        setNow(Date.now());
      } else if (current && state === "background") {
        void scheduleNotification(current);
      }
    });
    return () => subscription.remove();
  }, [cancelNotification, scheduleNotification]);

  useEffect(() => () => void cancelNotification(), [cancelNotification]);

  return {
    timer,
    remainingMs: timer ? getRemainingMs(timer, now) : 0,
    now,
    start,
    stop,
    adjust,
  };
}
