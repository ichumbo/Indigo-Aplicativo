import { Ionicons } from "@expo/vector-icons";
import React, { useEffect } from "react";
import { Modal, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import Animated, { ReduceMotion, ZoomIn, FadeInDown } from "react-native-reanimated";
import { radius, space, type } from "@/constants/design";
import { PressableScale } from "@/components/ui/pressable-scale";
import { successHaptic } from "@/components/ui/haptics";
import { useAppTheme } from "@/hooks/use-app-theme";
import { Medal, PersonalRecord, buildWorkoutShareText, formatDuration } from "@/services/student-streak-service";

export type WorkoutCelebration = {
  workoutName: string;
  durationMinutes?: number;
  volumeKg: number;
  completedSets: number;
  records: PersonalRecord[];
  streak: number;
  newMedals: Medal[];
};

/** Comemoração ao concluir o treino. "Continuar" segue para o resumo/feedback de sempre. */
export function WorkoutCelebrationModal({
  data,
  color,
  onContinue,
}: {
  data: WorkoutCelebration | null;
  color: string;
  onContinue: () => void;
}) {
  const { theme } = useAppTheme();

  useEffect(() => {
    if (data) successHaptic();
  }, [data]);

  if (!data) return null;

  const share = () => {
    void Share.share({ message: buildWorkoutShareText(data) }).catch(() => undefined);
  };

  const stats = [
    { icon: "time-outline" as const, label: "Tempo", value: formatDuration(data.durationMinutes) },
    { icon: "barbell-outline" as const, label: "Volume", value: data.volumeKg > 0 ? `${data.volumeKg.toLocaleString("pt-BR")} kg` : "-" },
    { icon: "checkmark-done-outline" as const, label: "Séries", value: String(data.completedSets) },
    { icon: "flame-outline" as const, label: "Sequência", value: String(data.streak) },
  ];

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onContinue} statusBarTranslucent>
      <View style={styles.backdrop}>
        <Animated.View
          entering={FadeInDown.duration(320).reduceMotion(ReduceMotion.System)}
          style={[styles.sheet, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
        >
          <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            <Animated.View
              entering={ZoomIn.delay(120).springify().damping(12).reduceMotion(ReduceMotion.System)}
              style={[styles.trophy, { backgroundColor: color }]}
            >
              <Ionicons name="trophy" size={40} color="#FFFFFF" />
            </Animated.View>
            <Text style={[styles.title, { color: theme.text }]}>Treino concluído</Text>
            <Text style={[styles.subtitle, { color: theme.textSecondary }]}>{data.workoutName}</Text>

            <View style={styles.grid}>
              {stats.map((stat) => (
                <View key={stat.label} style={[styles.stat, { backgroundColor: theme.cardSecondary, borderColor: theme.cardBorder }]}>
                  <Ionicons name={stat.icon} size={18} color={color} />
                  <Text style={[styles.statValue, { color: theme.text }]}>{stat.value}</Text>
                  <Text style={[styles.caption, { color: theme.textSecondary }]}>{stat.label}</Text>
                </View>
              ))}
            </View>

            {data.records.length ? (
              <View style={styles.block}>
                <Text style={[styles.blockTitle, { color: theme.text }]}>Recordes pessoais</Text>
                {data.records.map((record) => (
                  <View key={record.exerciseId} style={styles.line}>
                    <Ionicons name="trending-up" size={16} color={color} />
                    <Text style={[styles.lineText, { color: theme.text }]} numberOfLines={2}>
                      {record.exerciseName}: {record.newBestKg} kg
                      <Text style={{ color: theme.textSecondary }}> (antes {record.previousBestKg} kg)</Text>
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}

            {data.newMedals.length ? (
              <View style={styles.block}>
                <Text style={[styles.blockTitle, { color: theme.text }]}>Nova medalha</Text>
                {data.newMedals.map((medal) => (
                  <View key={medal.id} style={[styles.medal, { borderColor: color }]}>
                    <Ionicons name={medal.icon as keyof typeof Ionicons.glyphMap} size={20} color={color} />
                    <View style={styles.flex}>
                      <Text style={[styles.lineText, { color: theme.text, fontWeight: "800" }]}>{medal.title}</Text>
                      <Text style={[styles.caption, { color: theme.textSecondary }]}>{medal.description}</Text>
                    </View>
                  </View>
                ))}
              </View>
            ) : null}

            <PressableScale
              style={[styles.secondaryButton, { borderColor: theme.cardBorder, backgroundColor: theme.cardSecondary }]}
              onPress={share}
              accessibilityRole="button"
              accessibilityLabel="Compartilhar treino"
            >
              <Ionicons name="share-social-outline" size={18} color={color} />
              <Text style={[styles.buttonText, { color: theme.text }]}>Compartilhar</Text>
            </PressableScale>
            <PressableScale
              style={[styles.primaryButton, { backgroundColor: color }]}
              onPress={onContinue}
              accessibilityRole="button"
              accessibilityLabel="Continuar para o resumo do treino"
            >
              <Text style={[styles.buttonText, { color: theme.brand.onPrimary }]}>Continuar</Text>
              <Ionicons name="arrow-forward" size={18} color={theme.brand.onPrimary} />
            </PressableScale>
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "center", padding: space.lg },
  sheet: { borderWidth: 1, borderRadius: radius.xl, maxHeight: "90%", width: "100%", maxWidth: 480, alignSelf: "center" },
  content: { padding: space.xl, gap: space.md, alignItems: "stretch" },
  trophy: { width: 80, height: 80, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", alignSelf: "center" },
  title: { ...type.heading, textAlign: "center" },
  subtitle: { ...type.body, textAlign: "center", marginTop: -space.sm },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  stat: { flexBasis: "47%", flexGrow: 1, borderWidth: 1, borderRadius: radius.md, padding: space.md, gap: 2 },
  statValue: { ...type.title },
  caption: { ...type.caption },
  block: { gap: space.sm },
  blockTitle: { fontSize: 15, fontWeight: "800" },
  line: { flexDirection: "row", alignItems: "center", gap: space.sm },
  lineText: { ...type.body, flex: 1 },
  medal: { flexDirection: "row", alignItems: "center", gap: space.md, borderWidth: 1, borderRadius: radius.md, padding: space.md },
  flex: { flex: 1 },
  primaryButton: { flexDirection: "row", gap: space.sm, alignItems: "center", justifyContent: "center", borderRadius: radius.md, paddingVertical: 14 },
  secondaryButton: {
    flexDirection: "row",
    gap: space.sm,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
    borderWidth: 1,
    paddingVertical: 14,
  },
  buttonText: { fontSize: 15, fontWeight: "800" },
});
