import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Platform, Pressable, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Svg, { Circle, Line, Path, Text as SvgText } from "react-native-svg";

import { useAppTheme } from "@/hooks/use-app-theme";
import type { ExercisePerformancePoint, PerformanceMetric } from "@/services/exercise-performance";
import { fmtNum, shortDate } from "./detail-utils";

const H = 180;
const PX = 18;
const PT = 20;
const PB = 26;
const FONT = Platform.OS === "web" ? "system-ui, -apple-system, sans-serif" : undefined;

export type ChartMetricOption = { id: PerformanceMetric; label: string; unit: string };

type Props<P extends string> = {
  accent: string;
  points: ExercisePerformancePoint[];
  periods: { id: P; label: string }[];
  period: string;
  onPeriod: (p: P) => void;
  metrics: ChartMetricOption[];
  metric: PerformanceMetric;
  onMetric: (m: PerformanceMetric) => void;
  selectedId?: string;
  onSelect: (p: ExercisePerformancePoint) => void;
};

export function ExerciseLoadChart<P extends string>({
  accent,
  points,
  periods,
  period,
  onPeriod,
  metrics,
  metric,
  onMetric,
  selectedId,
  onSelect,
}: Props<P>) {
  const { theme } = useAppTheme();
  const [w, setW] = useState(0);
  const option = metrics.find((m) => m.id === metric) ?? metrics[0];
  const data = points
    .map((p) => ({ p, v: p.values[option?.id ?? metric] }))
    .filter((d): d is { p: ExercisePerformancePoint; v: number } => typeof d.v === "number");

  const found = data.findIndex((d) => d.p.id === selectedId);
  const selIdx = found >= 0 ? found : data.length - 1;
  const sel = data[selIdx];
  const prev = selIdx > 0 ? data[selIdx - 1] : undefined;
  const diff = sel && prev ? sel.v - prev.v : null;

  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
      <View style={styles.head}>
        <View style={[styles.iconBox, { backgroundColor: `${accent}1F` }]}>
          <Ionicons name="analytics-outline" size={17} color={accent} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
            Progressão
          </Text>
          <Text style={[styles.subtitle, { color: theme.textSecondary }]} numberOfLines={1}>
            Toque nos pontos para ver cada treino
          </Text>
        </View>
      </View>

      <View style={[styles.segment, { backgroundColor: theme.cardSecondary, borderColor: theme.cardBorder }]}>
        {periods.map((p) => {
          const active = p.id === period;
          return (
            <TouchableOpacity
              key={p.id}
              activeOpacity={0.75}
              onPress={() => onPeriod(p.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={[styles.segItem, active && { backgroundColor: accent }]}
            >
              <Text style={[styles.segText, { color: active ? "#FFFFFF" : theme.textSecondary }]} numberOfLines={1}>
                {p.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {metrics.length > 1 ? (
        <View style={styles.metricRow}>
          {metrics.map((m) => {
            const active = m.id === option?.id;
            return (
              <TouchableOpacity
                key={m.id}
                activeOpacity={0.75}
                onPress={() => onMetric(m.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[styles.metricChip, { borderColor: active ? accent : theme.cardBorder, backgroundColor: active ? `${accent}1F` : "transparent" }]}
              >
                <Text style={[styles.metricText, { color: active ? accent : theme.textSecondary }]} numberOfLines={1}>
                  {m.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      ) : null}

      {sel ? (
        <View style={styles.readout}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.readCap, { color: theme.textMuted }]} numberOfLines={1}>
              {shortDate(sel.p.date)} · {sel.p.sessionName}
            </Text>
            <Text style={[styles.readVal, { color: theme.text }]}>
              {fmtNum(sel.v)} <Text style={[styles.readUnit, { color: theme.textSecondary }]}>{option?.unit}</Text>
            </Text>
          </View>
          {diff !== null ? <DeltaPill diff={diff} unit={option?.unit ?? ""} /> : null}
        </View>
      ) : null}

      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ width: "100%", height: data.length < 2 ? 96 : H }}>
        {data.length < 2 ? (
          <View style={styles.empty}>
            <Ionicons name="stats-chart-outline" size={24} color={theme.textMuted} />
            <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
              Registre ao menos 2 treinos para ver a curva.
            </Text>
          </View>
        ) : w > 0 ? (
          <Chart data={data} width={w} accent={accent} selIdx={selIdx} onSelect={(i) => onSelect(data[i].p)} unit={option?.unit ?? ""} />
        ) : null}
      </View>
    </View>
  );
}

export function DeltaPill({ diff, unit }: { diff: number; unit: string }) {
  const { theme } = useAppTheme();
  const same = Math.abs(diff) < 0.05;
  const color = same ? theme.textSecondary : diff > 0 ? theme.success : theme.error;
  return (
    <View style={[styles.pill, { backgroundColor: same ? theme.cardSecondary : `${color}1F` }]}>
      <Text style={[styles.pillText, { color }]} numberOfLines={1}>
        {same ? "±0" : `${diff > 0 ? "+" : "−"}${fmtNum(Math.abs(diff))}`}
        {unit ? ` ${unit}` : ""}
      </Text>
    </View>
  );
}

function Chart({
  data,
  width,
  accent,
  selIdx,
  onSelect,
  unit,
}: {
  data: { p: ExercisePerformancePoint; v: number }[];
  width: number;
  accent: string;
  selIdx: number;
  onSelect: (i: number) => void;
  unit: string;
}) {
  const { theme } = useAppTheme();
  const vs = data.map((d) => d.v);
  const pad = Math.max((Math.max(...vs) - Math.min(...vs)) * 0.15, 1);
  const min = Math.min(...vs) - pad;
  const max = Math.max(...vs) + pad;
  const range = max - min || 1;
  const x = (i: number) => PX + (i / (data.length - 1)) * (width - PX * 2);
  const y = (v: number) => PT + (1 - (v - min) / range) * (H - PT - PB);
  const pts = data.map((d, i) => ({ x: x(i), y: y(d.v) }));
  const path = pts.map((p, i) => `${i ? "L" : "M"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const last = data.length - 1;
  const showEvery = Math.ceil(data.length / 5);
  const grid = [PT, PT + (H - PT - PB) / 2, H - PB];

  return (
    <View>
      <Svg width={width} height={H}>
        {grid.map((gy) => (
          <Line key={gy} x1={PX} y1={gy} x2={width - PX} y2={gy} stroke={theme.cardBorder} strokeWidth={1} />
        ))}
        <Line x1={pts[selIdx].x} y1={PT - 6} x2={pts[selIdx].x} y2={H - PB} stroke={theme.textMuted} strokeDasharray="3,4" strokeWidth={1} />
        <Path d={path} stroke={accent} strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
        {pts.map((p, i) => {
          const isSel = i === selIdx;
          const isLast = i === last;
          return (
            <Circle
              key={data[i].p.id}
              cx={p.x}
              cy={p.y}
              r={isSel ? 6.5 : isLast ? 5 : 3.5}
              fill={isSel || isLast ? accent : theme.card}
              stroke={isSel ? theme.text : accent}
              strokeWidth={isSel ? 2.5 : 2}
            />
          );
        })}
        {data.map((d, i) =>
          i % showEvery === 0 || i === last ? (
            <SvgText
              fontFamily={FONT}
              key={`l-${d.p.id}`}
              x={pts[i].x}
              y={H - 6}
              fill={i === selIdx ? theme.text : theme.textMuted}
              fontSize={10}
              fontWeight={i === selIdx ? "700" : "500"}
              textAnchor={i === 0 ? "start" : i === last ? "end" : "middle"}
            >
              {shortDate(d.p.date)}
            </SvgText>
          ) : null,
        )}
      </Svg>
      <View style={[StyleSheet.absoluteFill, { flexDirection: "row" }]}>
        {data.map((d, i) => (
          <Pressable
            key={`t-${d.p.id}`}
            style={{ flex: 1 }}
            onPress={() => onSelect(i)}
            accessibilityRole="button"
            accessibilityLabel={`${shortDate(d.p.date)}, ${fmtNum(d.v)} ${unit}`}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 22, borderWidth: 1, padding: 16, marginBottom: 14 },
  head: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 14 },
  iconBox: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 19, fontWeight: "800" },
  subtitle: { fontSize: 13, marginTop: 1 },
  segment: { flexDirection: "row", borderRadius: 14, borderWidth: 1, padding: 3 },
  segItem: { flex: 1, minWidth: 0, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center", paddingHorizontal: 2 },
  segText: { fontSize: 12, fontWeight: "700" },
  metricRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  metricChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  metricText: { fontSize: 12, fontWeight: "700" },
  readout: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 16, marginBottom: 4 },
  readCap: { fontSize: 10, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase" },
  readVal: { fontSize: 28, fontWeight: "800", letterSpacing: -0.5, marginTop: 2 },
  readUnit: { fontSize: 14, fontWeight: "700" },
  pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  pillText: { fontSize: 12, fontWeight: "800" },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 20 },
  emptyText: { fontSize: 13, textAlign: "center" },
});
