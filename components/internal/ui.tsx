import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";

import { useAppTheme } from "@/hooks/use-app-theme";

export type AppTheme = ReturnType<typeof useAppTheme>["theme"];
type IconName = React.ComponentProps<typeof Ionicons>["name"];

/** Quadrado de ícone 34px, raio 11, fundo da cor a 12%. */
export function IconTile({ name, color, size = 17 }: { name: IconName; color: string; size?: number }) {
  return (
    <View style={[s.tile, { backgroundColor: `${color}1F` }]}>
      <Ionicons name={name} size={size} color={color} />
    </View>
  );
}

/** Cabeçalho de seção: título + contador opcional. */
export function SectionLabel({ title, meta, theme }: { title: string; meta?: string; theme: AppTheme }) {
  return (
    <View style={s.section}>
      <Text style={[s.sectionTitle, { color: theme.text }]}>{title}</Text>
      {meta ? <Text style={[s.sectionMeta, { color: theme.textMuted }]}>{meta}</Text> : null}
    </View>
  );
}

/** Variação +/− em pílula. `goodWhenDown` pinta queda como positiva. */
export function DeltaPill({ value, unit, goodWhenDown = true }: { value: number; unit: string; goodWhenDown?: boolean }) {
  const rounded = Math.round(value * 10) / 10;
  const flat = rounded === 0;
  const good = flat ? null : goodWhenDown ? rounded < 0 : rounded > 0;
  const color = flat ? "#9A9A9A" : good ? "#22C55E" : "#F59E0B";
  const sign = rounded > 0 ? "+" : rounded < 0 ? "−" : "";
  return (
    <View style={[s.pill, { backgroundColor: `${color}1F` }]}>
      <Ionicons name={flat ? "remove" : rounded < 0 ? "arrow-down" : "arrow-up"} size={11} color={color} />
      <Text style={[s.pillText, { color }]}>
        {sign}
        {Math.abs(rounded).toLocaleString("pt-BR")} {unit}
      </Text>
    </View>
  );
}

export const internalStyles = StyleSheet.create({
  card: { borderRadius: 20, borderWidth: 1, padding: 16 },
  eyebrow: { color: "rgba(255,255,255,0.75)", fontSize: 11, fontWeight: "700", letterSpacing: 0.8 },
  hero: { borderRadius: 22, padding: 20 },
  darkBlock: { backgroundColor: "#0E0E0E", borderRadius: 16, padding: 14 },
  darkCap: { color: "rgba(255,255,255,0.6)", fontSize: 10, fontWeight: "700", letterSpacing: 0.8 },
  darkVal: { color: "#fff", fontSize: 17, fontWeight: "800", marginTop: 3 },
});

const s = StyleSheet.create({
  tile: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  section: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginTop: 8, marginBottom: 10 },
  sectionTitle: { fontSize: 17, fontWeight: "800", letterSpacing: -0.2 },
  sectionMeta: { fontSize: 12, fontWeight: "600" },
  pill: { flexDirection: "row", alignItems: "center", gap: 3, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  pillText: { fontSize: 11, fontWeight: "800" },
});
