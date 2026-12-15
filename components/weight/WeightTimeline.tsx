import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useAppTheme } from "@/hooks/use-app-theme";
import { PressScale } from "@/components/home-motion";
import { DiffPill } from "./WeightChartCard";
import { fmtKg, type WeightRecord } from "./types";

type Props = {
  accent: string;
  records: WeightRecord[];
  onAdd: () => void;
  onDelete: (id: string) => void;
};

/** Histórico como linha do tempo, mais recente no topo. */
export function WeightTimeline({ accent, records, onAdd, onDelete }: Props) {
  const { theme } = useAppTheme();
  const list = records.slice().reverse();

  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
      <View style={styles.head}>
        <View style={[styles.iconBox, { backgroundColor: `${accent}1F` }]}>
          <Ionicons name="time-outline" size={17} color={accent} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
            Histórico
          </Text>
          <Text style={[styles.sub, { color: theme.textSecondary }]} numberOfLines={1}>
            {records.length} {records.length === 1 ? "pesagem" : "pesagens"}
          </Text>
        </View>
        <PressScale
          style={[styles.addBtn, { backgroundColor: accent }]}
          onPress={onAdd}
          accessibilityLabel="Novo registro de peso"
        >
          <Ionicons name="add" size={16} color="#fff" />
          <Text style={styles.addText}>Novo</Text>
        </PressScale>
      </View>

      {list.length === 0 ? (
        <Text style={[styles.empty, { color: theme.textSecondary }]}>Nenhuma pesagem registrada ainda.</Text>
      ) : (
        list.map((item, i) => {
          const prev = list[i + 1];
          const isFirst = i === 0;
          const isLastRow = i === list.length - 1;
          return (
            <View key={item.id} style={styles.row}>
              <View style={styles.rail}>
                <View
                  style={[
                    styles.dot,
                    isFirst
                      ? { backgroundColor: accent, borderColor: accent }
                      : { backgroundColor: theme.card, borderColor: theme.textMuted },
                  ]}
                />
                {!isLastRow ? <View style={[styles.line, { backgroundColor: theme.cardBorder }]} /> : null}
              </View>
              <View style={[styles.body, !isLastRow && { borderBottomColor: theme.divider, borderBottomWidth: 1 }]}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.date, { color: theme.textMuted }]} numberOfLines={1}>
                    {item.fullDate.toUpperCase()}
                  </Text>
                  <Text style={[styles.weight, { color: theme.text }]} numberOfLines={1}>
                    {fmtKg(item.weight)} <Text style={[styles.unit, { color: theme.textSecondary }]}>kg</Text>
                  </Text>
                  {item.note ? (
                    <Text style={[styles.note, { color: theme.textSecondary }]} numberOfLines={1}>
                      {item.note}
                    </Text>
                  ) : null}
                </View>
                {prev ? (
                  <DiffPill diff={item.weight - prev.weight} />
                ) : (
                  <View style={[styles.startPill, { backgroundColor: theme.cardSecondary }]}>
                    <Text style={[styles.startText, { color: theme.textSecondary }]}>Inicial</Text>
                  </View>
                )}
                <Pressable
                  onPress={() => onDelete(item.id)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`Excluir registro de ${item.fullDate}`}
                  style={[styles.del, { backgroundColor: theme.cardSecondary }]}
                >
                  <Ionicons name="trash-outline" size={14} color={theme.textMuted} />
                </Pressable>
              </View>
            </View>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 22, borderWidth: 1, padding: 16, marginBottom: 14 },
  head: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 8 },
  iconBox: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 17, fontWeight: "800" },
  sub: { fontSize: 12, fontWeight: "500", marginTop: 1 },
  addBtn: { flexDirection: "row", alignItems: "center", gap: 4, height: 36, paddingHorizontal: 14, borderRadius: 999 },
  addText: { color: "#fff", fontSize: 13, fontWeight: "800" },
  empty: { fontSize: 13, paddingVertical: 16, textAlign: "center" },
  row: { flexDirection: "row" },
  rail: { width: 22, alignItems: "center", paddingTop: 20 },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
  line: { width: 2, flex: 1, marginTop: 4 },
  body: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 12, marginLeft: 8 },
  date: { fontSize: 10, fontWeight: "700", letterSpacing: 0.8 },
  weight: { fontSize: 20, fontWeight: "800", marginTop: 2 },
  unit: { fontSize: 12, fontWeight: "700" },
  note: { fontSize: 12, marginTop: 1 },
  startPill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  startText: { fontSize: 12, fontWeight: "700" },
  del: { width: 30, height: 30, borderRadius: 10, alignItems: "center", justifyContent: "center" },
});
