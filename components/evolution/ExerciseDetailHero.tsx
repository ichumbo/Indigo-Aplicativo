import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";

import type { ExercisePerformanceSummary } from "@/services/exercise-performance";
import { fmtNum, pointLoad } from "./detail-utils";

const BLOCK = "#0E0E0E";

export function ExerciseDetailHero({ accent, summary }: { accent: string; summary: ExercisePerformanceSummary }) {
  const isBodyweight = summary.loadUnit === "none";
  const unit = isBodyweight ? "" : summary.loadUnit || "kg";
  const lastPoint = summary.points[summary.points.length - 1];
  const current = (lastPoint ? pointLoad(lastPoint) : undefined) ?? summary.primaryMetricValue;
  const loads = summary.points.map(pointLoad).filter((v): v is number => typeof v === "number");
  const loadRecord = summary.records.find((r) => r.metric === "load" || r.metric === "bestSet");
  const pr = loadRecord?.value ?? (loads.length ? Math.max(...loads) : undefined);
  const volume = summary.points.reduce((acc, p) => acc + (p.volume ?? p.values.volume ?? 0), 0);
  const reps = summary.points.reduce((acc, p) => acc + (p.values.reps ?? 0), 0);
  const trendIcon: keyof typeof Ionicons.glyphMap =
    summary.status === "evolving" ? "trending-up" : summary.status === "declining" ? "trending-down" : "remove";

  const blocks = [
    { label: "RECORDE", value: pr !== undefined && !isBodyweight ? fmtNum(pr) : "—", unit: pr !== undefined && !isBodyweight ? unit : "" },
    { label: "VOLUME", value: volume > 0 ? (volume >= 1000 ? fmtNum(volume / 1000) : fmtNum(volume, 0)) : "—", unit: volume >= 1000 ? `t` : volume > 0 ? unit : "" },
    { label: "REPS", value: reps > 0 ? String(reps) : "—", unit: "" },
  ];

  return (
    <View style={[styles.card, { backgroundColor: accent }]}>
      <View style={styles.top}>
        <View style={styles.flex}>
          <Text style={styles.name} numberOfLines={2}>
            {summary.exerciseName}
          </Text>
          <Text style={styles.group} numberOfLines={1}>
            {summary.muscleGroup}
            {summary.equipmentName ? ` · ${summary.equipmentName}` : ""}
          </Text>
        </View>
        <View style={styles.iconBox}>
          <Ionicons name="barbell" size={17} color="#FFFFFF" />
        </View>
      </View>

      <Text style={styles.caption}>{isBodyweight ? "EXERCÍCIO COM PESO CORPORAL" : "CARGA ATUAL"}</Text>
      <View style={styles.bigRow}>
        <Text style={styles.big}>{isBodyweight || current === undefined ? "—" : fmtNum(current)}</Text>
        {!isBodyweight ? <Text style={styles.bigUnit}>{unit}</Text> : null}
        <View style={styles.pill}>
          <Ionicons name={trendIcon} size={13} color="#FFFFFF" />
          <Text style={styles.pillText} numberOfLines={1}>
            {summary.variationLabel}
          </Text>
        </View>
      </View>

      <View style={styles.blocks}>
        {blocks.map((b) => (
          <View key={b.label} style={styles.block}>
            <Text style={styles.blockValue} numberOfLines={1}>
              {b.value}
              {b.unit ? <Text style={styles.blockUnit}> {b.unit}</Text> : null}
            </Text>
            <Text style={styles.blockLabel} numberOfLines={1}>
              {b.label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 22, padding: 18, marginBottom: 14 },
  top: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  flex: { flex: 1, minWidth: 0 },
  name: { color: "#FFFFFF", fontSize: 21, fontWeight: "800", letterSpacing: -0.2 },
  group: { color: "rgba(255,255,255,0.8)", fontSize: 13, marginTop: 3 },
  iconBox: { width: 34, height: 34, borderRadius: 11, backgroundColor: "rgba(255,255,255,0.18)", alignItems: "center", justifyContent: "center" },
  caption: { color: "rgba(255,255,255,0.75)", fontSize: 11, fontWeight: "700", letterSpacing: 0.6, marginTop: 18 },
  bigRow: { flexDirection: "row", alignItems: "flex-end", flexWrap: "wrap", marginTop: 2 },
  big: { color: "#FFFFFF", fontSize: 44, fontWeight: "800", lineHeight: 48, letterSpacing: -1 },
  bigUnit: { color: "rgba(255,255,255,0.75)", fontSize: 20, fontWeight: "700", marginLeft: 4, marginBottom: 6 },
  pill: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "rgba(255,255,255,0.18)", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, marginLeft: "auto", marginBottom: 8, maxWidth: "100%" },
  pillText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800", flexShrink: 1 },
  blocks: { flexDirection: "row", gap: 8, marginTop: 16 },
  block: { flex: 1, minWidth: 0, backgroundColor: BLOCK, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 10 },
  blockValue: { color: "#FFFFFF", fontSize: 17, fontWeight: "800" },
  blockUnit: { color: "rgba(255,255,255,0.6)", fontSize: 12, fontWeight: "700" },
  blockLabel: { color: "rgba(255,255,255,0.6)", fontSize: 9, fontWeight: "700", letterSpacing: 0.3, marginTop: 4 },
});
