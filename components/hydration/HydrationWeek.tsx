import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useAppTheme } from "@/hooks/use-app-theme";

export type WeekBar = { iso: string; name: string; number: number; consumed: number; target: number; isToday: boolean; isSelected: boolean; isFuture: boolean };

type Props = { accent: string; title: string; days: WeekBar[]; onSelect: (iso: string) => void; showToday: boolean; onToday: () => void };

const BAR_H = 120;

/** Semana em barras; linha tracejada = meta; toque escolhe o dia. */
export function HydrationWeek({ accent, title, days, onSelect, showToday, onToday }: Props) {
  const { theme } = useAppTheme();
  const max = Math.max(1, ...days.map((d) => Math.max(d.consumed, d.target))) * 1.08;
  const goal = days.find((d) => d.isSelected)?.target ?? days[0]?.target ?? 2000;
  const goalY = BAR_H - (goal / max) * BAR_H;

  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
      <View style={styles.head}>
        <View style={[styles.iconBox, { backgroundColor: `${accent}1F` }]}>
          <Ionicons name="bar-chart-outline" size={17} color={accent} />
        </View>
        <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
          {title}
        </Text>
        {showToday ? (
          <Pressable onPress={onToday} accessibilityRole="button" style={[styles.todayPill, { backgroundColor: theme.text }]}>
            <Text style={[styles.todayText, { color: theme.background }]}>Hoje</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.chart}>
        <View style={[styles.goalLine, { top: goalY, borderColor: theme.textMuted }]} />
        {days.map((d) => {
          const h = d.isFuture ? 0 : Math.max(4, (d.consumed / max) * BAR_H);
          const hit = !d.isFuture && d.consumed >= d.target;
          const color = d.isSelected ? accent : hit ? theme.text : theme.textMuted;
          return (
            <Pressable
              key={d.iso}
              style={styles.col}
              onPress={() => onSelect(d.iso)}
              accessibilityRole="button"
              accessibilityState={{ selected: d.isSelected }}
              accessibilityLabel={`${d.name} ${d.number}: ${d.consumed} ml`}
            >
              <View style={[styles.track, { height: BAR_H }]}>
                <View style={[styles.bar, { height: h, backgroundColor: color, opacity: d.isSelected || hit ? 1 : 0.45 }]} />
              </View>
              <Text style={[styles.day, { color: d.isSelected ? theme.text : theme.textMuted }]}>{d.name}</Text>
              <View style={[styles.num, d.isSelected && { backgroundColor: accent }]}>
                <Text style={[styles.numText, { color: d.isSelected ? "#fff" : d.isToday ? accent : theme.textSecondary }]}>{d.number}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
      <Text style={[styles.legend, { color: theme.textMuted }]}>LINHA TRACEJADA = META DO DIA</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 22, borderWidth: 1, padding: 16, marginBottom: 14 },
  head: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 16 },
  iconBox: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  title: { flex: 1, fontSize: 17, fontWeight: "800" },
  todayPill: { height: 30, paddingHorizontal: 14, borderRadius: 999, justifyContent: "center" },
  todayText: { fontSize: 12, fontWeight: "800" },
  chart: { flexDirection: "row", gap: 6 },
  goalLine: { position: "absolute", left: 0, right: 0, borderTopWidth: 1, borderStyle: "dashed" },
  col: { flex: 1, alignItems: "center" },
  track: { width: "100%", justifyContent: "flex-end", alignItems: "center" },
  bar: { width: "62%", maxWidth: 26, borderRadius: 8 },
  day: { fontSize: 11, fontWeight: "700", marginTop: 8 },
  num: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", marginTop: 4 },
  numText: { fontSize: 12, fontWeight: "800" },
  legend: { fontSize: 10, fontWeight: "700", letterSpacing: 0.8, marginTop: 12 },
});
