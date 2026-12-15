import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { formatLoadNumber, LoadSuggestion } from "@/services/load-suggestion-service";

type Props = {
  suggestion: LoadSuggestion;
  brandColor: string;
  textColor: string;
  mutedColor: string;
  onApply: (load: string) => void;
};

const ACTION_ICON = {
  increase: "trending-up",
  keep: "remove",
  decrease: "trending-down",
} as const;

export function LoadSuggestionRow({ suggestion, brandColor, textColor, mutedColor, onApply }: Props) {
  const last = `${formatLoadNumber(suggestion.lastLoad)} ${suggestion.unit}${suggestion.lastReps ? ` × ${suggestion.lastReps}` : ""}`;
  const value = formatLoadNumber(suggestion.suggestedLoad);

  return (
    <View style={styles.row}>
      <Text style={[styles.last, { color: mutedColor }]} numberOfLines={1}>
        Última vez: <Text style={{ color: textColor, fontWeight: "700" }}>{last}</Text>
      </Text>
      <Pressable
        onPress={() => onApply(value.replace(",", "."))}
        style={({ pressed }) => [styles.pill, { backgroundColor: `${brandColor}1F`, borderColor: `${brandColor}55` }, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={`Usar sugestão de ${value} ${suggestion.unit}. ${suggestion.reason}`}
        hitSlop={6}
      >
        <Ionicons name={ACTION_ICON[suggestion.action]} size={14} color={brandColor} />
        <Text style={[styles.pillText, { color: textColor }]}>
          Sugestão: {value}
          <Text style={[styles.unit, { color: mutedColor }]}> {suggestion.unit}</Text>
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap", marginTop: 10, marginBottom: 12 },
  last: { fontSize: 12, flexShrink: 1 },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    minHeight: 32,
  },
  pillText: { fontSize: 13, fontWeight: "800", fontVariant: ["tabular-nums"] },
  unit: { fontSize: 11, fontWeight: "600" },
  pressed: { opacity: 0.7 },
});
