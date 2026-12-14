import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { router, useFocusEffect } from "expo-router";
import React, { useCallback, useMemo, useRef, useState } from "react";
import { Animated, Pressable, ScrollView, Share, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useCurrentSession } from "@/hooks/use-current-session";
import { useTrainerBranding } from "@/hooks/use-trainer-branding";
import {
  MONTH_NAMES,
  WEEKDAY_LABELS,
  buildMonthGrid,
  dateKey,
  trainedInMonth,
  weeksInARow,
} from "@/services/activity-calendar-service";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getStudentHomeDashboard } from "@/services/student-home-store";

const historyKey = (studentId: string) => `@dragoncorp/student_checkin_history:${studentId}`;

async function readCheckins(studentId: string): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(historyKey(studentId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

async function addCheckin(studentId: string, key: string) {
  const current = await readCheckins(studentId);
  if (current.includes(key)) return;
  await AsyncStorage.setItem(historyKey(studentId), JSON.stringify([...current, key].sort()));
}

/** Dias de treino: check-ins confirmados + dias com séries registradas + execuções concluídas. */
async function loadTrainedKeys(studentId: string): Promise<string[]> {
  const [dashboard, checkins] = await Promise.all([getStudentHomeDashboard(studentId), readCheckins(studentId)]);
  const keys = new Set<string>(checkins);
  dashboard.profile.executedSets?.forEach((set) => {
    const k = set.date?.split("T")[0];
    if (k) keys.add(k);
  });
  dashboard.training?.executions?.forEach((execution) => {
    if (execution.status !== "completed") return;
    const d = new Date(execution.finishedAt ?? execution.startedAt);
    keys.add(dateKey(d));
  });
  return [...keys].sort();
}

function longDate(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const weekday = date.toLocaleDateString("pt-BR", { weekday: "long" });
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}, ${d} de ${MONTH_NAMES[m - 1].toLowerCase()}`;
}

function DayDot({
  day,
  trained,
  isToday,
  inMonth,
  color,
}: {
  day: number;
  trained: boolean;
  isToday: boolean;
  inMonth: boolean;
  color: string;
}) {
  return (
    <View
      style={[
        styles.dot,
        { backgroundColor: inMonth ? "#2C2C30" : "transparent" },
        trained && { backgroundColor: color, borderColor: "#FFFFFF", borderWidth: 2 },
        isToday && !trained && { borderColor: "#FFFFFF", borderWidth: 2 },
      ]}
      accessible
      accessibilityLabel={`Dia ${day}${trained ? ", treinou" : ""}${isToday ? ", hoje" : ""}`}
    >
      {trained ? (
        <Ionicons name="checkmark" size={16} color="#FFFFFF" />
      ) : (
        <Text style={[styles.dotText, { color: inMonth ? "#FFFFFF" : "rgba(255,255,255,0.22)" }]}>{day}</Text>
      )}
    </View>
  );
}

export default function StudentActivityScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useAppTheme();
  const { session } = useCurrentSession();
  const { primaryColor } = useTrainerBranding();
  const color = primaryColor || theme.primary;
  const today = useMemo(() => new Date(), []);
  const [month, setMonth] = useState({ y: today.getFullYear(), m: today.getMonth() });
  const [trainedKeys, setTrainedKeys] = useState<string[]>([]);
  const fade = useRef(new Animated.Value(1)).current;
  const pop = useRef(new Animated.Value(1)).current;

  const load = useCallback(() => {
    if (!session) return;
    loadTrainedKeys(session.user.id)
      .then(setTrainedKeys)
      .catch(() => undefined);
  }, [session]);

  useFocusEffect(load);

  const weeks = useMemo(() => buildMonthGrid(month.y, month.m, trainedKeys, today), [month, trainedKeys, today]);
  const inMonth = useMemo(() => trainedInMonth(trainedKeys, month.y, month.m), [trainedKeys, month]);
  const streakWeeks = useMemo(() => weeksInARow(trainedKeys, today), [trainedKeys, today]);
  const isCurrentMonth = month.y === today.getFullYear() && month.m === today.getMonth();
  const trainedToday = trainedKeys.includes(dateKey(today));

  const changeMonth = (delta: number) => {
    if (delta > 0 && isCurrentMonth) return;
    void Haptics.selectionAsync().catch(() => undefined);
    Animated.timing(fade, { toValue: 0, duration: 110, useNativeDriver: true }).start(() => {
      setMonth(({ y, m }) => {
        const d = new Date(y, m + delta, 1);
        return { y: d.getFullYear(), m: d.getMonth() };
      });
      Animated.timing(fade, { toValue: 1, duration: 180, useNativeDriver: true }).start();
    });
  };

  const registerToday = async () => {
    if (!session || trainedToday) return;
    await addCheckin(session.user.id, dateKey(today));
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    Animated.sequence([
      Animated.spring(pop, { toValue: 1.12, useNativeDriver: true, speed: 30, bounciness: 10 }),
      Animated.spring(pop, { toValue: 1, useNativeDriver: true, speed: 20 }),
    ]).start();
    setMonth({ y: today.getFullYear(), m: today.getMonth() });
    load();
  };

  const share = () => {
    void Share.share({
      message: `${streakWeeks} ${streakWeeks === 1 ? "semana seguida" : "semanas seguidas"} de treino e ${inMonth.length} ${
        inMonth.length === 1 ? "check-in" : "check-ins"
      } em ${MONTH_NAMES[month.m].toLowerCase()}.`,
    }).catch(() => undefined);
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }} showsVerticalScrollIndicator={false}>
        <View style={[styles.hero, { backgroundColor: color, paddingTop: insets.top + 8 }]}>
          <Ionicons name="barbell" size={170} color="rgba(255,255,255,0.12)" style={styles.heroArt} />
          <View style={styles.nav}>
            <TouchableOpacity onPress={() => router.back()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Voltar">
              <Ionicons name="chevron-back" size={26} color="#FFFFFF" />
            </TouchableOpacity>
            <Text style={styles.navTitle}>Minha atividade</Text>
            <TouchableOpacity onPress={share} hitSlop={12} accessibilityRole="button" accessibilityLabel="Compartilhar">
              <Ionicons name="share-outline" size={23} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <Animated.View style={[styles.streakRow, { transform: [{ scale: pop }] }]}>
            <Text style={styles.streakNumber}>{streakWeeks}</Text>
            <Ionicons name="flame-outline" size={44} color="#FFFFFF" style={{ marginTop: 6 }} />
          </Animated.View>
          <Text style={styles.streakLabel}>
            {streakWeeks === 1 ? "semana seguida de treino!" : "semanas seguidas de treino!"}
          </Text>

          <Pressable
            onPress={registerToday}
            disabled={trainedToday}
            style={({ pressed }) => [styles.registerBtn, pressed && { opacity: 0.75, transform: [{ scale: 0.98 }] }]}
            accessibilityRole="button"
            accessibilityLabel="Registrar atividade de hoje"
          >
            <Ionicons name={trainedToday ? "checkmark" : "add"} size={20} color="#FFFFFF" />
            <Text style={styles.registerText}>{trainedToday ? "Hoje registrado" : "Registrar Atividade"}</Text>
          </Pressable>
        </View>

        <View style={styles.monthNav}>
          <TouchableOpacity onPress={() => changeMonth(-1)} hitSlop={14} accessibilityLabel="Mês anterior">
            <Ionicons name="chevron-back" size={24} color={theme.text} />
          </TouchableOpacity>
          <Text style={[styles.monthTitle, { color: theme.text }]}>
            {MONTH_NAMES[month.m]} de {month.y}
          </Text>
          <TouchableOpacity onPress={() => changeMonth(1)} hitSlop={14} disabled={isCurrentMonth} accessibilityLabel="Próximo mês">
            <Ionicons name="chevron-forward" size={24} color={isCurrentMonth ? theme.textSecondary : theme.text} />
          </TouchableOpacity>
        </View>

        <Animated.View style={{ opacity: fade }}>
          <View style={styles.stats}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.statLabel, { color: theme.text }]}>Check-ins no mês</Text>
              <Text style={[styles.statValue, { color: theme.text }]}>
                {inMonth.length} {inMonth.length === 1 ? "CHECK-IN" : "CHECK-INS"}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.statLabel, { color: theme.text }]}>Sequência</Text>
              <Text style={[styles.statValue, { color }]}>
                {streakWeeks} {streakWeeks === 1 ? "semana" : "semanas"}
              </Text>
            </View>
          </View>

          <View style={styles.weekHeader}>
            {WEEKDAY_LABELS.map((label) => (
              <Text key={label} style={[styles.weekHeaderText, { color: theme.text }]}>
                {label}
              </Text>
            ))}
          </View>

          <View style={styles.grid}>
            {weeks.map((week) => (
              <View
                key={week.days[0].key}
                style={[
                  styles.weekRow,
                  { borderColor: "rgba(255,255,255,0.55)" },
                  week.isCurrent && { borderColor: color, backgroundColor: `${color}33` },
                ]}
              >
                {week.days.map((d) => (
                  <DayDot key={d.key} day={d.day} trained={d.trained} isToday={d.isToday} inMonth={d.inMonth} color={color} />
                ))}
              </View>
            ))}
          </View>

          <Text style={[styles.historyTitle, { color: theme.text }]}>Histórico diário de atividades</Text>
          {inMonth.length === 0 ? (
            <Text style={[styles.historyEmpty, { color: theme.textSecondary }]}>
              Nenhuma atividade neste mês. Conclua um treino ou toque em Registrar Atividade.
            </Text>
          ) : (
            inMonth.map((key) => (
              <View key={key} style={[styles.historyItem, { borderColor: theme.cardBorder, backgroundColor: theme.card }]}>
                <View style={[styles.historyIcon, { backgroundColor: `${color}26` }]}>
                  <Ionicons name="checkmark" size={16} color={color} />
                </View>
                <Text style={[styles.historyText, { color: theme.text }]}>{longDate(key)}</Text>
              </View>
            ))
          )}
        </Animated.View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  hero: { paddingHorizontal: 22, paddingBottom: 26, overflow: "hidden" },
  heroArt: { position: "absolute", right: -24, bottom: -6, transform: [{ rotate: "-20deg" }] },
  nav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 22 },
  navTitle: { color: "#FFFFFF", fontSize: 18, fontWeight: "600" },
  streakRow: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" },
  streakNumber: { color: "#FFFFFF", fontSize: 64, fontWeight: "800", letterSpacing: -2, lineHeight: 70 },
  streakLabel: { color: "#FFFFFF", fontSize: 17, marginTop: 4, marginBottom: 18 },
  registerBtn: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 8,
    borderWidth: 1.5,
    borderColor: "#FFFFFF",
    borderRadius: 999,
    paddingVertical: 12,
    paddingHorizontal: 26,
  },
  registerText: { color: "#FFFFFF", fontSize: 16, fontWeight: "500" },
  monthNav: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 22,
    paddingTop: 22,
    paddingBottom: 18,
  },
  monthTitle: { fontSize: 18, fontWeight: "600" },
  stats: { flexDirection: "row", paddingHorizontal: 22, gap: 12, marginBottom: 22 },
  statLabel: { fontSize: 14, fontWeight: "600", marginBottom: 6 },
  statValue: { fontSize: 15, fontWeight: "700" },
  weekHeader: { flexDirection: "row", paddingHorizontal: 14, marginBottom: 12 },
  weekHeaderText: { flex: 1, textAlign: "center", fontSize: 16, fontWeight: "600" },
  grid: { paddingHorizontal: 14, gap: 10 },
  weekRow: { flexDirection: "row", justifyContent: "space-around", borderWidth: 1.5, borderRadius: 16, paddingVertical: 9 },
  dot: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  dotText: { fontSize: 13, fontWeight: "700" },
  historyTitle: { fontSize: 18, fontWeight: "700", paddingHorizontal: 22, marginTop: 30, marginBottom: 12 },
  historyEmpty: { paddingHorizontal: 22, fontSize: 14, lineHeight: 20 },
  historyItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginHorizontal: 22,
    marginBottom: 8,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  historyIcon: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  historyText: { fontSize: 15, fontWeight: "500" },
});
