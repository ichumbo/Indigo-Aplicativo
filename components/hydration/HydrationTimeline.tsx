import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { useAppTheme } from "@/hooks/use-app-theme";
import type { HydrationLogEntry } from "@/services/hydration-service";

type Props = { accent: string; logs: HydrationLogEntry[]; onRemove: (id: string) => void };

const SOURCE: Record<string, string> = { cup: "Copo", bottle: "Garrafa", shaker: "Squeeze", custom: "Personalizado" };

/** Registros do dia em linha do tempo; o mais recente pode ser desfeito. */
export function HydrationTimeline({ accent, logs, onRemove }: Props) {
  const { theme } = useAppTheme();
  const narrow = useWindowDimensions().width < 360;
  const list = logs.slice().sort((a, b) => b.timestamp - a.timestamp);

  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
      <View style={styles.head}>
        <View style={[styles.iconBox, { backgroundColor: `${accent}1F` }]}>
          <Ionicons name="time-outline" size={17} color={accent} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.title, { color: theme.text }]}>Registros do dia</Text>
          <Text style={[styles.sub, { color: theme.textSecondary }]} numberOfLines={1}>
            {list.length} {list.length === 1 ? "registro" : "registros"}
          </Text>
        </View>
      </View>

      {list.length === 0 ? (
        <Text style={[styles.empty, { color: theme.textSecondary }]}>Nenhum registro de água nesta data.</Text>
      ) : (
        list.map((item, i) => {
          const first = i === 0;
          const lastRow = i === list.length - 1;
          return (
            <View key={item.id} style={styles.row}>
              <View style={styles.rail}>
                <View
                  style={[
                    styles.dot,
                    first ? { backgroundColor: accent, borderColor: accent } : { backgroundColor: theme.card, borderColor: theme.textMuted },
                  ]}
                />
                {!lastRow ? <View style={[styles.line, { backgroundColor: theme.cardBorder }]} /> : null}
              </View>
              <View style={[styles.body, !lastRow && { borderBottomWidth: 1, borderBottomColor: theme.divider }]}>
                <Text style={[styles.time, { color: theme.textSecondary }]}>{item.timeFormatted}</Text>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.amount, { color: theme.text }]} numberOfLines={1}>
                    +{item.amount.toLocaleString("pt-BR")} <Text style={[styles.unit, { color: theme.textSecondary }]}>ml</Text>
                  </Text>
                  <Text style={[styles.src, { color: theme.textMuted }]} numberOfLines={1}>
                    {(item.source && SOURCE[item.source]) || "Água"}
                  </Text>
                </View>
                {first ? (
                  <Pressable
                    onPress={() => onRemove(item.id)}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Desfazer último registro"
                    style={[styles.undo, { backgroundColor: theme.cardSecondary }]}
                  >
                    <Ionicons name="arrow-undo" size={13} color={theme.text} />
                    {narrow ? null : <Text style={[styles.undoText, { color: theme.text }]}>Desfazer</Text>}
                  </Pressable>
                ) : (
                  <Pressable
                    onPress={() => onRemove(item.id)}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={`Excluir registro das ${item.timeFormatted}`}
                    style={[styles.del, { backgroundColor: theme.cardSecondary }]}
                  >
                    <Ionicons name="trash-outline" size={14} color={theme.textMuted} />
                  </Pressable>
                )}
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
  head: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 6 },
  iconBox: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 17, fontWeight: "800" },
  sub: { fontSize: 12, marginTop: 1 },
  empty: { fontSize: 13, textAlign: "center", paddingVertical: 16 },
  row: { flexDirection: "row" },
  rail: { width: 22, alignItems: "center", paddingTop: 19 },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
  line: { width: 2, flex: 1, marginTop: 4 },
  body: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 11, marginLeft: 8 },
  time: { width: 40, fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"] },
  amount: { fontSize: 18, fontWeight: "800" },
  unit: { fontSize: 12, fontWeight: "700" },
  src: { fontSize: 12, marginTop: 1 },
  undo: { flexDirection: "row", alignItems: "center", gap: 5, height: 30, paddingHorizontal: 10, borderRadius: 999 },
  undoText: { fontSize: 12, fontWeight: "700" },
  del: { width: 30, height: 30, borderRadius: 10, alignItems: "center", justifyContent: "center" },
});
