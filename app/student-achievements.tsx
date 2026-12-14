import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import React, { useCallback, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import { radius, space, type } from "@/constants/design";
import { useResponsiveLayout } from "@/constants/responsive";
import { Enter } from "@/components/ui/enter";
import { WorkoutReminderCard } from "@/components/workout-reminder-card";
import { StandardScreenHeader } from "@/components/StandardScreenHeader";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useCurrentSession } from "@/hooks/use-current-session";
import { useTrainerBranding } from "@/hooks/use-trainer-branding";
import { loadStudentStreak } from "@/services/student-streak-loader";
import { StreakSummary } from "@/services/student-streak-service";

function formatKey(key?: string) {
  if (!key) return "";
  const [y, m, d] = key.split("-");
  return `${d}/${m}/${y}`;
}

export default function StudentAchievementsScreen() {
  const { session } = useCurrentSession();
  const { theme } = useAppTheme();
  const { primaryColor } = useTrainerBranding();
  const layout = useResponsiveLayout();
  const color = primaryColor || theme.primary;
  const [summary, setSummary] = useState<StreakSummary | null>(null);
  const [error, setError] = useState("");

  useFocusEffect(
    useCallback(() => {
      if (!session) return;
      loadStudentStreak(session.user.id)
        .then((result) => setSummary(result.summary))
        .catch(() => setError("Não foi possível carregar suas conquistas."));
    }, [session])
  );

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StandardScreenHeader title="Conquistas" subtitle="Sequência, meta, medalhas e lembrete" onBack={() => router.back()} />
      {!summary ? (
        <View style={styles.center}>
          {error ? <Text style={{ color: theme.textSecondary }}>{error}</Text> : <ActivityIndicator color={color} />}
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.content, { paddingHorizontal: layout.horizontalPadding, maxWidth: layout.contentMaxWidth }]}
        >
          <Enter index={0}>
            <View style={styles.statsRow}>
              {[
                { label: "Sequência atual", value: summary.currentStreak, icon: "flame" as const },
                { label: "Melhor sequência", value: summary.bestStreak, icon: "trending-up" as const },
                { label: "Dias de treino", value: summary.totalTrainingDays, icon: "calendar" as const },
              ].map((stat) => (
                <View key={stat.label} style={[styles.stat, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
                  <Ionicons name={stat.icon} size={18} color={color} />
                  <Text style={[styles.statValue, { color: theme.text }]}>{stat.value}</Text>
                  <Text style={[styles.caption, { color: theme.textSecondary }]}>{stat.label}</Text>
                </View>
              ))}
            </View>
            <Text style={[styles.caption, { color: theme.textSecondary }]}>
              A sequência conta seus dias de treino e tolera até {summary.allowedRestDays}{" "}
              {summary.allowedRestDays === 1 ? "dia" : "dias"} de descanso entre eles, de acordo com sua meta de{" "}
              {summary.weeklyTarget} treinos por semana.
            </Text>
          </Enter>

          {session ? <WorkoutReminderCard studentId={session.user.id} color={color} /> : null}

          <Text style={[styles.section, { color: theme.text }]}>Medalhas</Text>
          {summary.medals.map((medal, index) => (
            <Enter key={medal.id} index={index + 1}>
              <View
                style={[
                  styles.medal,
                  { backgroundColor: theme.card, borderColor: medal.earned ? color : theme.cardBorder, opacity: medal.earned ? 1 : 0.6 },
                ]}
                accessibilityLabel={`${medal.title}: ${medal.earned ? "conquistada" : "bloqueada"}`}
              >
                <View style={[styles.medalIcon, { backgroundColor: medal.earned ? color + "22" : theme.cardSecondary }]}>
                  <Ionicons
                    name={(medal.earned ? medal.icon : "lock-closed-outline") as keyof typeof Ionicons.glyphMap}
                    size={22}
                    color={medal.earned ? color : theme.textSecondary}
                  />
                </View>
                <View style={styles.flex}>
                  <Text style={[styles.medalTitle, { color: theme.text }]}>{medal.title}</Text>
                  <Text style={[styles.caption, { color: theme.textSecondary }]}>{medal.description}</Text>
                </View>
                <Text style={[styles.caption, { color: medal.earned ? color : theme.textSecondary }]}>
                  {medal.earned ? formatKey(medal.earnedOn) : "Bloqueada"}
                </Text>
              </View>
            </Enter>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  content: { paddingVertical: space.lg, gap: space.md, width: "100%", alignSelf: "center" },
  statsRow: { flexDirection: "row", gap: space.sm, marginBottom: space.md },
  stat: { flex: 1, borderWidth: 1, borderRadius: radius.lg, padding: space.md, gap: space.xs, alignItems: "flex-start" },
  statValue: { ...type.heading },
  caption: { ...type.caption },
  section: { ...type.title, marginTop: space.md },
  medal: { flexDirection: "row", alignItems: "center", gap: space.md, borderWidth: 1, borderRadius: radius.lg, padding: space.md },
  medalIcon: { width: 44, height: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  flex: { flex: 1 },
  medalTitle: { fontSize: 15, fontWeight: "800" },
});
