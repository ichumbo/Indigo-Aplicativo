import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { radius, space, type } from "@/constants/design";
import { PressableScale } from "@/components/ui/pressable-scale";
import { useAppTheme } from "@/hooks/use-app-theme";
import { StreakSummary, latestMedals } from "@/services/student-streak-service";

/** Card da home do aluno: sequência, barra da meta semanal e últimas medalhas. */
export function StudentStreakCard({ summary, color }: { summary: StreakSummary; color: string }) {
  const { theme } = useAppTheme();
  const recent = latestMedals(summary, 3);
  const earnedCount = summary.medals.filter((m) => m.earned).length;

  return (
    <PressableScale
      style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
      onPress={() => router.push("/student-achievements" as never)}
      accessibilityRole="button"
      accessibilityLabel={`Sequência de ${summary.currentStreak} treinos. Meta da semana ${summary.weeklyDone} de ${summary.weeklyTarget}. Ver conquistas`}
    >
      <View style={styles.row}>
        <View style={[styles.flameCircle, { backgroundColor: color + "22" }]}>
          <Ionicons name={summary.currentStreak > 0 ? "flame" : "flame-outline"} size={24} color={color} />
        </View>
        <View style={styles.flex}>
          <Text style={[styles.streakValue, { color: theme.text }]}>
            {summary.currentStreak} {summary.currentStreak === 1 ? "treino" : "treinos"} seguidos
          </Text>
          <Text style={[styles.caption, { color: theme.textSecondary }]}>
            {summary.currentStreak > 0
              ? summary.trainedToday
                ? "Sequência mantida hoje."
                : `Treine em até ${summary.allowedRestDays + 1} ${summary.allowedRestDays === 0 ? "dia" : "dias"} para manter.`
              : "Comece hoje uma nova sequência."}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
      </View>

      <View style={styles.goalHeader}>
        <Text style={[styles.label, { color: theme.textSecondary }]}>Meta da semana</Text>
        <Text style={[styles.label, { color: theme.text }]}>
          {summary.weeklyDone}/{summary.weeklyTarget} treinos
        </Text>
      </View>
      <View
        style={[styles.track, { backgroundColor: theme.cardSecondary }]}
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: 100, now: summary.weeklyPercent }}
      >
        <View style={[styles.fill, { width: `${summary.weeklyPercent}%`, backgroundColor: color }]} />
      </View>

      <View style={styles.medalsRow}>
        {recent.length ? (
          recent.map((medal) => (
            <View key={medal.id} style={[styles.medalPill, { backgroundColor: theme.cardSecondary, borderColor: theme.cardBorder }]}>
              <Ionicons name={medal.icon as keyof typeof Ionicons.glyphMap} size={14} color={color} />
              <Text style={[styles.medalText, { color: theme.text }]} numberOfLines={1}>
                {medal.title}
              </Text>
            </View>
          ))
        ) : (
          <Text style={[styles.caption, { color: theme.textSecondary }]}>Conclua seu primeiro treino para ganhar a primeira medalha.</Text>
        )}
      </View>
      <Text style={[styles.caption, { color: theme.textSecondary }]}>
        {earnedCount} de {summary.medals.length} medalhas conquistadas
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.lg, padding: space.lg, gap: space.md, marginBottom: space.lg },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  flex: { flex: 1 },
  flameCircle: { width: 44, height: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  streakValue: { ...type.title },
  caption: { ...type.caption },
  label: { fontSize: 13, fontWeight: "700" },
  goalHeader: { flexDirection: "row", justifyContent: "space-between" },
  track: { height: 8, borderRadius: radius.pill, overflow: "hidden" },
  fill: { height: "100%", borderRadius: radius.pill },
  medalsRow: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  medalPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    paddingVertical: 6,
    maxWidth: "100%",
  },
  medalText: { fontSize: 12, fontWeight: "700" },
});
