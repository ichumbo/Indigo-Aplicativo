import { Ionicons } from "@expo/vector-icons";
import { Animated, StyleSheet, useWindowDimensions, Text, TouchableOpacity, View } from "react-native";

import { useAppTheme } from "@/hooks/use-app-theme";
import { useEntrance } from "./useEntrance";

export type EvolutionStatusFilter = "all" | "evolving" | "stable" | "declining";

type PeriodTab<T extends string> = { id: T; label: string };

type Props<T extends string> = {
  accent: string;
  periodTabs: PeriodTab<T>[];
  periodPreset: T | "custom";
  onSelectPeriod: (id: T) => void;
  onOpenCalendar: () => void;
  evolvingCount: number;
  stableCount: number;
  decliningCount: number;
  statusFilter: EvolutionStatusFilter;
  onToggleStatus: (status: Exclude<EvolutionStatusFilter, "all">) => void;
};

export function EvolutionSummary<T extends string>({
  accent,
  periodTabs,
  periodPreset,
  onSelectPeriod,
  onOpenCalendar,
  evolvingCount,
  stableCount,
  decliningCount,
  statusFilter,
  onToggleStatus,
}: Props<T>) {
  const { theme } = useAppTheme();
  const narrow = useWindowDimensions().width < 360;
  const heroIn = useEntrance(0);
  const periodIn = useEntrance(1);

  const total = evolvingCount + stableCount + decliningCount;
  const percent = total > 0 ? Math.round((evolvingCount / total) * 100) : 0;
  const green = theme.success;
  const neutral = theme.textSecondary;
  const red = theme.error;

  const stats: {
    id: Exclude<EvolutionStatusFilter, "all">;
    label: string;
    value: number;
    color: string;
    icon: keyof typeof Ionicons.glyphMap;
  }[] = [
    { id: "evolving", label: "EM EVOLUÇÃO", value: evolvingCount, color: green, icon: "trending-up" },
    { id: "stable", label: "ESTÁVEIS", value: stableCount, color: neutral, icon: "remove" },
    { id: "declining", label: "EM QUEDA", value: decliningCount, color: red, icon: "trending-down" },
  ];

  return (
    <View>
      <Animated.View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }, heroIn]}>
        <View style={styles.heroTop}>
          <View style={styles.flex}>
            <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
              Evolução de Cargas
            </Text>
            <Text style={[styles.subtitle, { color: theme.textSecondary }]} numberOfLines={2}>
              {total} exercícios acompanhados no período
            </Text>
          </View>
          <View style={[styles.iconBox, { backgroundColor: `${accent}1F` }]}>
            <Ionicons name="stats-chart" size={17} color={accent} />
          </View>
        </View>

        <View style={styles.bigRow}>
          <Text style={[styles.bigNumber, { color: theme.text }]}>{percent}</Text>
          <Text style={[styles.bigUnit, { color: theme.textSecondary }]}>%</Text>
          <Text style={[styles.bigCaption, { color: theme.textSecondary }]} numberOfLines={2}>
            dos exercícios{"\n"}em evolução
          </Text>
        </View>

        <View style={[styles.track, { backgroundColor: theme.cardBorder }]}>
          {total > 0 ? (
            <>
              <View style={{ flex: evolvingCount, backgroundColor: green }} />
              <View style={{ flex: stableCount, backgroundColor: `${neutral}66` }} />
              <View style={{ flex: decliningCount, backgroundColor: red }} />
            </>
          ) : null}
        </View>

        <View style={styles.statsRow}>
          {stats.map((stat) => {
            const active = statusFilter === stat.id;
            return (
              <TouchableOpacity
                key={stat.id}
                activeOpacity={0.75}
                onPress={() => onToggleStatus(stat.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`${stat.label}: ${stat.value}`}
                style={[
                  styles.stat,
                  { borderColor: active ? stat.color : theme.cardBorder },
                  active && { backgroundColor: `${stat.color}1F` },
                ]}
              >
                <View style={styles.statHead}>
                  <Ionicons name={stat.icon} size={14} color={stat.color} />
                  <Text style={[styles.statValue, { color: theme.text }]}>{stat.value}</Text>
                </View>
                <Text style={[styles.statLabel, narrow && styles.statLabelNarrow, { color: active ? stat.color : theme.textSecondary }]} numberOfLines={2}>
                  {stat.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </Animated.View>

      <Animated.View style={[styles.periodRow, periodIn]}>
        <View style={[styles.segment, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
          {periodTabs.map((tab) => {
            const active = periodPreset === tab.id;
            return (
              <TouchableOpacity
                key={tab.id}
                activeOpacity={0.75}
                onPress={() => onSelectPeriod(tab.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[styles.segmentItem, narrow && styles.segmentItemNarrow, active && { backgroundColor: accent }]}
              >
                <Text
                  style={[styles.segmentText, narrow && styles.segmentTextNarrow, { color: active ? "#FFFFFF" : theme.textSecondary }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <TouchableOpacity
          activeOpacity={0.75}
          onPress={onOpenCalendar}
          accessibilityRole="button"
          accessibilityLabel="Escolher intervalo personalizado"
          style={[
            styles.calendarBtn,
            { backgroundColor: periodPreset === "custom" ? `${accent}1F` : theme.card, borderColor: periodPreset === "custom" ? accent : theme.cardBorder },
          ]}
        >
          <Ionicons name="calendar-outline" size={18} color={periodPreset === "custom" ? accent : theme.textSecondary} />
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  card: { borderWidth: 1, borderRadius: 22, padding: 18, marginBottom: 14 },
  heroTop: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  title: { fontSize: 20, fontWeight: "800", letterSpacing: -0.2 },
  subtitle: { fontSize: 13, marginTop: 3 },
  iconBox: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  bigRow: { flexDirection: "row", alignItems: "flex-end", marginTop: 16 },
  bigNumber: { fontSize: 44, fontWeight: "800", lineHeight: 48, letterSpacing: -1 },
  bigUnit: { fontSize: 20, fontWeight: "700", marginLeft: 2, marginBottom: 6 },
  bigCaption: { fontSize: 13, marginLeft: 12, marginBottom: 6, lineHeight: 17, flexShrink: 1 },
  track: { height: 6, borderRadius: 999, overflow: "hidden", flexDirection: "row", marginTop: 14 },
  statsRow: { flexDirection: "row", gap: 8, marginTop: 16 },
  stat: { flex: 1, minWidth: 0, borderWidth: 1, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 10 },
  statHead: { flexDirection: "row", alignItems: "center", gap: 6 },
  statValue: { fontSize: 18, fontWeight: "800" },
  statLabel: { fontSize: 10, fontWeight: "700", letterSpacing: 0.3, marginTop: 4 },
  statLabelNarrow: { fontSize: 9, letterSpacing: 0 },
  segmentTextNarrow: { fontSize: 12 },
  segmentItemNarrow: { paddingHorizontal: 1 },
  periodRow: { flexDirection: "row", gap: 8, marginBottom: 12 },
  segment: { flex: 1, flexDirection: "row", borderWidth: 1, borderRadius: 14, padding: 4 },
  segmentItem: { flex: 1, minWidth: 0, borderRadius: 10, paddingVertical: 9, paddingHorizontal: 4, alignItems: "center", justifyContent: "center" },
  segmentText: { fontSize: 13, fontWeight: "700" },
  calendarBtn: { width: 46, borderWidth: 1, borderRadius: 14, alignItems: "center", justifyContent: "center" },
});
