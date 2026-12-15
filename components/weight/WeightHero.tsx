import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";

import { PressScale } from "@/components/home-motion";
import { fmtKg } from "./types";

type Props = {
  accent: string;
  current: number;
  start: number;
  goal: number;
  progress: number; // 0-100
  remaining: number;
  lastDate?: string;
  onRegister: () => void;
};

/** Hero vermelho sólido: peso atual, variação e régua início → atual → meta. */
export function WeightHero({ accent, current, start, goal, progress, remaining, lastDate, onRegister }: Props) {
  const delta = current - start;
  const deltaLabel = `${delta > 0 ? "+" : delta < 0 ? "−" : ""}${fmtKg(Math.abs(delta))} kg`;
  const pos = Math.min(100, Math.max(0, progress));

  return (
    <View style={[styles.hero, { backgroundColor: accent }]}>
      <View style={styles.topRow}>
        <Text style={styles.eyebrow}>PESO ATUAL</Text>
        {lastDate ? (
          <Text style={styles.eyebrow} numberOfLines={1}>
            {lastDate.toUpperCase()}
          </Text>
        ) : null}
      </View>

      <View style={styles.valueRow}>
        <Text style={styles.value} numberOfLines={1} adjustsFontSizeToFit>
          {fmtKg(current)}
        </Text>
        <Text style={styles.unit}>kg</Text>
      </View>

      <View style={styles.chipsRow}>
        <View style={styles.darkChip}>
          <Ionicons name={delta <= 0 ? "trending-down" : "trending-up"} size={13} color="#fff" />
          <Text style={styles.darkChipText} numberOfLines={1}>
            {deltaLabel} desde o início
          </Text>
        </View>
      </View>

      {/* Régua */}
      <View style={styles.ruler} accessibilityLabel={`Progresso da meta ${pos}%`}>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${pos}%` }]} />
        </View>
        <View style={[styles.markerWrap, { left: `${pos}%` }]}>
          <View style={[styles.marker, { borderColor: accent }]} />
        </View>
      </View>
      <View style={styles.rulerLabels}>
        <View style={styles.rulerCol}>
          <Text style={styles.rulerCap}>INÍCIO</Text>
          <Text style={styles.rulerVal}>{fmtKg(start)} kg</Text>
        </View>
        <View style={[styles.rulerCol, { alignItems: "center" }]}>
          <Text style={styles.rulerCap}>PROGRESSO</Text>
          <Text style={styles.rulerVal}>{pos}%</Text>
        </View>
        <View style={[styles.rulerCol, { alignItems: "flex-end" }]}>
          <Text style={styles.rulerCap}>META</Text>
          <Text style={styles.rulerVal}>{fmtKg(goal)} kg</Text>
        </View>
      </View>

      <View style={styles.bottomRow}>
        <View style={styles.remainBlock}>
          <Text style={styles.remainCap}>FALTAM</Text>
          <Text style={styles.remainVal} numberOfLines={1}>
            {fmtKg(remaining)} <Text style={styles.remainUnit}>kg</Text>
          </Text>
        </View>
        <PressScale style={styles.cta} onPress={onRegister} accessibilityLabel="Registrar peso">
          <Ionicons name="add" size={18} color="#0E0E0E" />
          <Text style={styles.ctaText} numberOfLines={1}>
            Registrar peso
          </Text>
        </PressScale>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: 22, padding: 20, marginBottom: 14 },
  topRow: { flexDirection: "row", justifyContent: "space-between", gap: 12 },
  eyebrow: { color: "rgba(255,255,255,0.75)", fontSize: 11, fontWeight: "700", letterSpacing: 0.8 },
  valueRow: { flexDirection: "row", alignItems: "flex-end", marginTop: 6, gap: 6 },
  value: { color: "#fff", fontSize: 54, fontWeight: "800", letterSpacing: -1.5, lineHeight: 60 },
  unit: { color: "#fff", fontSize: 20, fontWeight: "700", marginBottom: 10 },
  chipsRow: { flexDirection: "row", marginTop: 6 },
  darkChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#0E0E0E",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    maxWidth: "100%",
  },
  darkChipText: { color: "#fff", fontSize: 12, fontWeight: "700" },
  ruler: { marginTop: 22, height: 18, justifyContent: "center" },
  track: { height: 6, borderRadius: 999, backgroundColor: "rgba(0,0,0,0.28)", overflow: "hidden" },
  fill: { height: 6, backgroundColor: "#fff", borderRadius: 999 },
  markerWrap: { position: "absolute", top: 0, marginLeft: -9 },
  marker: { width: 18, height: 18, borderRadius: 9, backgroundColor: "#fff", borderWidth: 4 },
  rulerLabels: { flexDirection: "row", marginTop: 10 },
  rulerCol: { flex: 1 },
  rulerCap: { color: "rgba(255,255,255,0.75)", fontSize: 10, fontWeight: "700", letterSpacing: 0.8 },
  rulerVal: { color: "#fff", fontSize: 14, fontWeight: "800", marginTop: 2 },
  bottomRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 18,
    backgroundColor: "#0E0E0E",
    borderRadius: 16,
    padding: 8,
    paddingLeft: 14,
  },
  remainBlock: { flex: 1, minWidth: 0 },
  remainCap: { color: "rgba(255,255,255,0.6)", fontSize: 10, fontWeight: "700", letterSpacing: 0.8 },
  remainVal: { color: "#fff", fontSize: 20, fontWeight: "800" },
  remainUnit: { fontSize: 13, fontWeight: "700" },
  cta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#fff",
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 44,
  },
  ctaText: { color: "#0E0E0E", fontSize: 14, fontWeight: "800" },
});
