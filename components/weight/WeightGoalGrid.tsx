import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";

import { useAppTheme } from "@/hooks/use-app-theme";

export type GoalCell = { label: string; value: string; icon: keyof typeof Ionicons.glyphMap; color: string };

/** Grade 2x2 de dados da meta: largura 48,5%, altura fixa. */
export function WeightGoalGrid({ cells }: { cells: GoalCell[] }) {
  const { theme } = useAppTheme();
  return (
    <View style={styles.grid}>
      {cells.map((c) => (
        <View key={c.label} style={[styles.cell, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
          <View style={[styles.iconBox, { backgroundColor: `${c.color}1F` }]}>
            <Ionicons name={c.icon} size={17} color={c.color} />
          </View>
          <View>
            <Text style={[styles.label, { color: theme.textMuted }]} numberOfLines={1}>
              {c.label}
            </Text>
            <Text style={[styles.value, { color: theme.text }]} numberOfLines={1} adjustsFontSizeToFit>
              {c.value}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 10, marginBottom: 14 },
  cell: { width: "48.5%", height: 112, borderRadius: 18, borderWidth: 1, padding: 14, justifyContent: "space-between" },
  iconBox: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  label: { fontSize: 10, fontWeight: "700", letterSpacing: 0.8 },
  value: { fontSize: 18, fontWeight: "800", marginTop: 2 },
});
