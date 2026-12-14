import { Ionicons } from "@expo/vector-icons";
import { memo } from "react";
import { Animated, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";

import { useAppTheme } from "@/hooks/use-app-theme";
import { useEntrance } from "./useEntrance";

export type EvolutionRowItem = {
  id: string;
  name: string;
  category: string;
  lastInfo: string;
  status: "evolving" | "stable" | "declining" | "bodyweight";
  badgeLabel: string;
  trendType: "ascending" | "flat" | "descending" | "none";
};

const TREND_PATHS: Record<Exclude<EvolutionRowItem["trendType"], "none">, number[]> = {
  ascending: [16, 16, 10, 4],
  flat: [10, 10, 10, 10],
  descending: [4, 8, 14, 16],
};
const XS = [4, 19, 34, 50];

function Sparkline({ trend, color }: { trend: EvolutionRowItem["trendType"]; color: string }) {
  if (trend === "none") return null;
  const ys = TREND_PATHS[trend];
  const d = XS.map((x, i) => `${i === 0 ? "M" : "L"} ${x} ${ys[i]}`).join(" ");
  return (
    <Svg width={54} height={20}>
      <Path d={d} stroke={color} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <Circle cx={XS[3]} cy={ys[3]} r={2.6} fill={color} />
    </Svg>
  );
}

type Props = { item: EvolutionRowItem; index: number; accent: string; onPress: (item: EvolutionRowItem) => void };

function ExerciseEvolutionRowBase({ item, index, accent, onPress }: Props) {
  const { theme } = useAppTheme();
  const entrance = useEntrance(index);

  const statusColor =
    item.status === "evolving" ? theme.success : item.status === "declining" ? theme.error : theme.textSecondary;
  const icon: keyof typeof Ionicons.glyphMap =
    item.status === "bodyweight" ? "body-outline" : item.status === "evolving" ? "trending-up" : item.status === "declining" ? "trending-down" : "barbell-outline";

  return (
    <Animated.View style={entrance}>
      <TouchableOpacity
        activeOpacity={0.75}
        onPress={() => onPress(item)}
        accessibilityRole="button"
        accessibilityLabel={`${item.name}, ${item.badgeLabel}`}
        style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
      >
        <View style={[styles.iconBox, { backgroundColor: `${statusColor}1F` }]}>
          <Ionicons name={icon} size={17} color={statusColor} />
        </View>

        <View style={styles.info}>
          <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>
            {item.name}
          </Text>
          <View style={styles.metaRow}>
            <Text style={[styles.category, { color: accent }]} numberOfLines={1}>
              {item.category}
            </Text>
          </View>
          <Text style={[styles.last, { color: theme.textSecondary }]} numberOfLines={1}>
            {item.lastInfo}
          </Text>
        </View>

        <View style={styles.right}>
          <Sparkline trend={item.trendType} color={statusColor} />
          <View style={[styles.badge, { backgroundColor: `${statusColor}1F` }]}>
            <Text style={[styles.badgeText, { color: statusColor }]} numberOfLines={1}>
              {item.badgeLabel}
            </Text>
          </View>
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
}

export const ExerciseEvolutionRow = memo(ExerciseEvolutionRowBase);

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  iconBox: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  info: { flex: 1, minWidth: 0 },
  name: { fontSize: 15, fontWeight: "700" },
  metaRow: { flexDirection: "row", marginTop: 3 },
  category: { fontSize: 11, fontWeight: "700", letterSpacing: 0.2 },
  last: { fontSize: 12, marginTop: 2 },
  right: { alignItems: "flex-end", gap: 6, flexShrink: 0 },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, minWidth: 54, alignItems: "center" },
  badgeText: { fontSize: 12, fontWeight: "800" },
});
