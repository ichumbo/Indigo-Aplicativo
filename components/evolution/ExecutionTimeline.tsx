import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { useAppTheme } from "@/hooks/use-app-theme";
import type { ExercisePerformancePoint } from "@/services/exercise-performance";
import { DeltaPill } from "./ExerciseLoadChart";
import { pointLoad, setsRepsLoad, shortDate } from "./detail-utils";

type Props = {
  accent: string;
  points: ExercisePerformancePoint[];
  unit: string;
  selectedId?: string;
  onSelect: (p: ExercisePerformancePoint) => void;
};

export function ExecutionTimeline({ accent, points, unit, selectedId, onSelect }: Props) {
  const { theme } = useAppTheme();
  const ordered = points.map((p, i) => ({ p, prev: i > 0 ? points[i - 1] : undefined })).reverse();

  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
      <View style={styles.head}>
        <View style={[styles.iconBox, { backgroundColor: `${accent}1F` }]}>
          <Ionicons name="time-outline" size={17} color={accent} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
            Histórico de Execuções
          </Text>
          <Text style={[styles.subtitle, { color: theme.textSecondary }]} numberOfLines={1}>
            {points.length} {points.length === 1 ? "treino registrado" : "treinos registrados"}
          </Text>
        </View>
      </View>

      {ordered.map(({ p, prev }, index) => {
        const isSel = p.id === selectedId;
        const cur = pointLoad(p);
        const before = prev ? pointLoad(prev) : undefined;
        const diff = unit !== "none" && cur !== undefined && before !== undefined ? cur - before : null;
        const isLastRow = index === ordered.length - 1;
        return (
          <TouchableOpacity
            key={p.id || index}
            activeOpacity={0.75}
            onPress={() => onSelect(p)}
            accessibilityRole="button"
            accessibilityState={{ selected: isSel }}
            style={styles.row}
          >
            <View style={styles.rail}>
              <View style={[styles.dot, { borderColor: accent, backgroundColor: isSel || index === 0 ? accent : theme.card }]} />
              {!isLastRow ? <View style={[styles.line, { backgroundColor: theme.cardBorder }]} /> : null}
            </View>
            <View style={[styles.body, isSel && { backgroundColor: `${accent}14`, borderColor: `${accent}55` }, !isSel && { borderColor: "transparent" }]}>
              <View style={styles.bodyTop}>
                <Text style={[styles.date, { color: isSel ? theme.text : theme.textSecondary }]} numberOfLines={1}>
                  {shortDate(p.date)}
                  <Text style={{ color: theme.textMuted, fontWeight: "500" }}> · {p.sessionName}</Text>
                </Text>
                {diff !== null ? <DeltaPill diff={diff} unit={unit} /> : null}
              </View>
              <Text style={[styles.main, { color: theme.text }]} numberOfLines={2}>
                {setsRepsLoad(p, unit)}
              </Text>
              <Text style={[styles.best, { color: theme.textSecondary }]} numberOfLines={1}>
                Melhor série: {p.bestSetLabel}
              </Text>
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 22, borderWidth: 1, padding: 16, marginBottom: 14 },
  head: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 12 },
  iconBox: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 19, fontWeight: "800" },
  subtitle: { fontSize: 13, marginTop: 1 },
  row: { flexDirection: "row", gap: 10 },
  rail: { width: 14, alignItems: "center", paddingTop: 14 },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
  line: { width: 2, flex: 1, marginTop: 4, borderRadius: 999 },
  body: { flex: 1, minWidth: 0, borderWidth: 1, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12, marginBottom: 6 },
  bodyTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  date: { fontSize: 13, fontWeight: "800", flexShrink: 1 },
  main: { fontSize: 15, fontWeight: "700", marginTop: 4 },
  best: { fontSize: 12, marginTop: 2 },
});
