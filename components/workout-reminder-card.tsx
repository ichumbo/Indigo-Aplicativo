import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { radius, space, type } from "@/constants/design";
import { successHaptic, tapHaptic } from "@/components/ui/haptics";
import { useAppTheme } from "@/hooks/use-app-theme";
import {
  DEFAULT_REMINDER_PREFS,
  ReminderWeekday,
  WEEKDAY_LABELS,
  WorkoutReminderPrefs,
  applyReminderPrefs,
  formatReminderTime,
  isReminderSupported,
  loadReminderPrefs,
} from "@/services/student-reminder-service";

const HOURS = [6, 7, 8, 12, 17, 18, 19, 20, 21];

/** Lembrete do treino: dias + horário, notificação local semanal. */
export function WorkoutReminderCard({ studentId, color }: { studentId: string; color: string }) {
  const { theme } = useAppTheme();
  const [prefs, setPrefs] = useState<WorkoutReminderPrefs>(DEFAULT_REMINDER_PREFS);
  const [busy, setBusy] = useState(false);
  const supported = isReminderSupported();

  useEffect(() => {
    void loadReminderPrefs(studentId).then(setPrefs);
  }, [studentId]);

  const apply = async (next: Omit<WorkoutReminderPrefs, "scheduledIds">) => {
    setBusy(true);
    try {
      const result = await applyReminderPrefs(studentId, next);
      setPrefs(result.prefs);
      if (!result.ok) {
        if (result.reason === "permission_denied")
          Alert.alert("Notificações desativadas", "Permita notificações nos ajustes do aparelho para receber o lembrete.");
        else if (result.reason === "no_days") Alert.alert("Escolha os dias", "Selecione ao menos um dia para o lembrete.");
      } else if (next.enabled) {
        successHaptic();
      }
    } catch {
      Alert.alert("Lembrete", "Não foi possível salvar o lembrete agora.");
    } finally {
      setBusy(false);
    }
  };

  const toggleDay = (day: ReminderWeekday) => {
    tapHaptic();
    const days = prefs.days.includes(day) ? prefs.days.filter((d) => d !== day) : [...prefs.days, day];
    if (prefs.enabled) void apply({ ...prefs, days });
    else setPrefs({ ...prefs, days });
  };

  const setHour = (hour: number) => {
    tapHaptic();
    if (prefs.enabled) void apply({ ...prefs, hour, minute: 0 });
    else setPrefs({ ...prefs, hour, minute: 0 });
  };

  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
      <View style={styles.row}>
        <Ionicons name="alarm-outline" size={22} color={color} />
        <View style={styles.flex}>
          <Text style={[styles.title, { color: theme.text }]}>Lembrete do treino</Text>
          <Text style={[styles.caption, { color: theme.textSecondary }]}>
            {!supported
              ? "Disponível no app para celular."
              : prefs.enabled
              ? `${prefs.days.map((d) => WEEKDAY_LABELS[d]).join(", ")} às ${formatReminderTime(prefs.hour, prefs.minute)}`
              : "Receba um aviso no horário do treino."}
          </Text>
        </View>
        {busy ? (
          <ActivityIndicator color={color} />
        ) : (
          <Switch
            value={prefs.enabled}
            disabled={!supported}
            onValueChange={(enabled) => void apply({ ...prefs, enabled })}
            trackColor={{ true: color, false: theme.cardBorder }}
            accessibilityLabel="Ativar lembrete do treino"
          />
        )}
      </View>

      {supported ? (
        <>
          <View style={styles.chips}>
            {WEEKDAY_LABELS.map((label, index) => {
              const active = prefs.days.includes(index as ReminderWeekday);
              return (
                <Pressable
                  key={label}
                  onPress={() => toggleDay(index as ReminderWeekday)}
                  disabled={busy}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: active }}
                  accessibilityLabel={label}
                  style={[
                    styles.chip,
                    { borderColor: active ? color : theme.cardBorder, backgroundColor: active ? color : theme.cardSecondary },
                  ]}
                >
                  <Text style={[styles.chipText, { color: active ? theme.brand.onPrimary : theme.text }]}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.chips}>
            {HOURS.map((hour) => {
              const active = prefs.hour === hour;
              return (
                <Pressable
                  key={hour}
                  onPress={() => setHour(hour)}
                  disabled={busy}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                  style={[
                    styles.chip,
                    { borderColor: active ? color : theme.cardBorder, backgroundColor: active ? color + "22" : theme.cardSecondary },
                  ]}
                >
                  <Text style={[styles.chipText, { color: active ? color : theme.text }]}>{formatReminderTime(hour, 0)}</Text>
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.lg, padding: space.lg, gap: space.md, marginBottom: space.lg },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  flex: { flex: 1 },
  title: { fontSize: 15, fontWeight: "800" },
  caption: { ...type.caption },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  chip: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 6, minWidth: 44, alignItems: "center" },
  chipText: { fontSize: 12, fontWeight: "700" },
});
