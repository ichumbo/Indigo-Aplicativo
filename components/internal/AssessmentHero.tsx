import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";

import { PressScale } from "@/components/home-motion";
import { PhysicalAssessment, formatAssessmentDate, getAssessmentTypeLabel } from "@/services/assessment-store";
import { internalStyles as i } from "./ui";

type Props = {
  accent: string;
  latest: PhysicalAssessment;
  previous?: PhysicalAssessment;
  onOpen: () => void;
};

const fmt = (n?: number, digits = 1) =>
  typeof n === "number" ? n.toLocaleString("pt-BR", { maximumFractionDigits: digits }) : "—";

function delta(a?: number, b?: number) {
  if (typeof a !== "number" || typeof b !== "number") return null;
  const d = Math.round((a - b) * 10) / 10;
  return `${d > 0 ? "+" : d < 0 ? "−" : ""}${Math.abs(d).toLocaleString("pt-BR")}`;
}

/** Hero vermelho: última avaliação, medidas principais, variação e próximo retorno. */
export function AssessmentHero({ accent, latest, previous, onOpen }: Props) {
  const c = latest.composition ?? {};
  const p = previous?.composition ?? {};
  const weightDelta = delta(c.weightKg, p.weightKg);
  const nextDate = latest.nextAssessmentAt ? formatAssessmentDate(latest.nextAssessmentAt) : "";
  const metrics = [
    { cap: "GORDURA", val: fmt(c.bodyFatPercent), unit: "%", d: delta(c.bodyFatPercent, p.bodyFatPercent) },
    { cap: "MASSA MAGRA", val: fmt(c.leanMassKg), unit: "kg", d: delta(c.leanMassKg, p.leanMassKg) },
    { cap: "IMC", val: fmt(c.bmi), unit: "", d: delta(c.bmi, p.bmi) },
  ];

  return (
    <View style={[i.hero, { backgroundColor: accent }]}>
      <View style={styles.topRow}>
        <Text style={i.eyebrow}>ÚLTIMA AVALIAÇÃO</Text>
        <Text style={i.eyebrow} numberOfLines={1}>
          {formatAssessmentDate(latest.assessedAt).toUpperCase()}
        </Text>
      </View>
      <Text style={styles.type} numberOfLines={1}>
        {getAssessmentTypeLabel(latest.type)}
      </Text>

      <View style={styles.valueRow}>
        <Text style={styles.value} numberOfLines={1}>
          {fmt(c.weightKg)}
        </Text>
        <Text style={styles.unit}>kg</Text>
        {weightDelta ? (
          <View style={styles.chip}>
            <Text style={styles.chipText}>{weightDelta} kg vs anterior</Text>
          </View>
        ) : null}
      </View>

      <View style={[i.darkBlock, styles.metrics]}>
        {metrics.map((m, idx) => (
          <View key={m.cap} style={[styles.metric, idx > 0 && styles.metricDivider]}>
            <Text style={i.darkCap}>{m.cap}</Text>
            <Text style={i.darkVal} numberOfLines={1}>
              {m.val}
              {m.unit && m.val !== "—" ? <Text style={styles.metricUnit}> {m.unit}</Text> : null}
            </Text>
            <Text style={styles.metricDelta} numberOfLines={1}>
              {m.d ? `${m.d}${m.unit ? ` ${m.unit}` : ""}` : " "}
            </Text>
          </View>
        ))}
      </View>

      <View style={styles.bottomRow}>
        <View style={styles.next}>
          <Ionicons name="calendar-outline" size={15} color="#fff" />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={i.eyebrow}>PRÓXIMA AVALIAÇÃO</Text>
            <Text style={styles.nextVal} numberOfLines={1}>
              {nextDate || "A definir"}
            </Text>
          </View>
        </View>
        <PressScale style={styles.cta} onPress={onOpen} accessibilityLabel="Abrir laudo da última avaliação">
          <Text style={styles.ctaText}>Ver laudo</Text>
          <Ionicons name="arrow-forward" size={16} color="#0E0E0E" />
        </PressScale>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: "row", justifyContent: "space-between", gap: 12 },
  type: { color: "#fff", fontSize: 15, fontWeight: "700", marginTop: 6 },
  valueRow: { flexDirection: "row", alignItems: "flex-end", gap: 6, marginTop: 2, flexWrap: "wrap" },
  value: { color: "#fff", fontSize: 50, fontWeight: "800", letterSpacing: -1.5, lineHeight: 56 },
  unit: { color: "#fff", fontSize: 20, fontWeight: "700", marginBottom: 9 },
  chip: { backgroundColor: "#0E0E0E", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, marginBottom: 11, marginLeft: 4 },
  chipText: { color: "#fff", fontSize: 11, fontWeight: "700" },
  metrics: { flexDirection: "row", marginTop: 16, paddingHorizontal: 0 },
  metric: { flex: 1, paddingHorizontal: 12, minWidth: 0 },
  metricDivider: { borderLeftWidth: 1, borderLeftColor: "rgba(255,255,255,0.1)" },
  metricUnit: { fontSize: 12, fontWeight: "700", color: "rgba(255,255,255,0.7)" },
  metricDelta: { color: "rgba(255,255,255,0.55)", fontSize: 11, fontWeight: "700", marginTop: 2 },
  bottomRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 14 },
  next: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, minWidth: 0 },
  nextVal: { color: "#fff", fontSize: 15, fontWeight: "800", marginTop: 2 },
  cta: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "#fff", borderRadius: 12, paddingHorizontal: 14, height: 44 },
  ctaText: { color: "#0E0E0E", fontSize: 14, fontWeight: "800" },
});
