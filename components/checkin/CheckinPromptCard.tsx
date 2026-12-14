import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { HomeReveal } from "@/components/home-motion";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useTrainerBranding } from "@/hooks/use-trainer-branding";
import { listWeeklyCheckins, shouldPromptCheckin } from "@/services/checkin-store";

/** Lembrete do check-in semanal (domingo/segunda, enquanto a semana não foi respondida). */
export function CheckinPromptCard({ studentId, index = 3, today }: { studentId?: string; index?: number; today?: Date }) {
  const { theme } = useAppTheme();
  const { primaryColor } = useTrainerBranding();
  const [visible, setVisible] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      if (!studentId) return;
      listWeeklyCheckins(studentId).then((list) => {
        if (alive) setVisible(shouldPromptCheckin(today ?? new Date(), list.map((c) => c.weekKey)));
      });
      return () => {
        alive = false;
      };
    }, [studentId, today])
  );

  if (!visible) return null;
  return (
    <HomeReveal index={index}>
      <TouchableOpacity
        activeOpacity={0.75}
        onPress={() => router.push("/student-checkin" as never)}
        accessibilityRole="button"
        accessibilityLabel="Responder check-in da semana"
        style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
      >
        <View style={[styles.icon, { backgroundColor: `${primaryColor}1F` }]}>
          <Ionicons name="clipboard-outline" size={17} color={primaryColor} />
        </View>
        <View style={styles.body}>
          <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
            Check-in da semana
          </Text>
          <Text style={[styles.sub, { color: theme.textSecondary }]} numberOfLines={2}>
            Sono, energia, dor e dieta. Leva menos de 1 minuto.
          </Text>
        </View>
        <View style={[styles.pill, { backgroundColor: primaryColor }]}>
          <Text style={styles.pillText}>Responder</Text>
        </View>
      </TouchableOpacity>
    </HomeReveal>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 14,
    borderWidth: 1,
    borderRadius: 20,
    padding: 14,
    marginBottom: 16,
  },
  icon: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  body: { flex: 1, minWidth: 0 },
  title: { fontSize: 15, fontWeight: "800" },
  sub: { fontSize: 12.5, marginTop: 2, lineHeight: 17 },
  pill: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
  pillText: { color: "#FFFFFF", fontSize: 12.5, fontWeight: "800" },
});
