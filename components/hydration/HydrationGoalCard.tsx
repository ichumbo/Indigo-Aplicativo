import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useAppTheme } from "@/hooks/use-app-theme";

type Props = { accent: string; target: number; options: number[]; onPick: (ml: number) => void; onCalculate: () => void };

/** Meta diária: atalhos de meta e calculadora. */
export function HydrationGoalCard({ accent, target, options, onPick, onCalculate }: Props) {
  const { theme } = useAppTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
      <View style={styles.head}>
        <View style={[styles.iconBox, { backgroundColor: `${accent}1F` }]}>
          <Ionicons name="flag-outline" size={17} color={accent} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.title, { color: theme.text }]}>Meta diária</Text>
          <Text style={[styles.sub, { color: theme.textSecondary }]} numberOfLines={1}>
            {target.toLocaleString("pt-BR")} ml por dia
          </Text>
        </View>
      </View>

      <View style={styles.pills}>
        {options.map((m) => {
          const active = m === target;
          return (
            <Pressable
              key={m}
              onPress={() => onPick(m)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={[
                styles.pill,
                { borderColor: active ? theme.text : theme.cardBorder, backgroundColor: active ? theme.text : theme.cardSecondary },
              ]}
            >
              <Text style={[styles.pillText, { color: active ? theme.background : theme.textSecondary }]}>
                {(m / 1000).toFixed(1).replace(".", ",")} L
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Pressable onPress={onCalculate} accessibilityRole="button" style={[styles.calc, { backgroundColor: theme.cardSecondary }]}>
        <Ionicons name="calculator-outline" size={16} color={theme.text} />
        <Text style={[styles.calcText, { color: theme.text }]} numberOfLines={1}>
          Calcular minha meta ideal
        </Text>
        <Ionicons name="chevron-forward" size={16} color={theme.textMuted} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 22, borderWidth: 1, padding: 16, marginBottom: 14 },
  head: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 14 },
  iconBox: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 17, fontWeight: "800" },
  sub: { fontSize: 12, marginTop: 1 },
  pills: { flexDirection: "row", gap: 6 },
  pill: { flex: 1, height: 36, borderRadius: 999, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  pillText: { fontSize: 13, fontWeight: "800" },
  calc: { flexDirection: "row", alignItems: "center", gap: 10, height: 46, borderRadius: 14, paddingHorizontal: 14, marginTop: 12 },
  calcText: { flex: 1, fontSize: 14, fontWeight: "700" },
});
