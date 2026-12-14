import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Line, Path, Text as SvgText } from "react-native-svg";

import { useAppTheme } from "@/hooks/use-app-theme";
import { fmtKg, type WeightRecord } from "./types";

type Props = {
  accent: string;
  data: WeightRecord[];
  periods: string[];
  period: string;
  onPeriod: (p: string) => void;
  selectedIndex: number | null;
  onSelect: (i: number) => void;
  goal: number;
};

const H = 190;
const FONT = Platform.OS === "web" ? "system-ui, -apple-system, sans-serif" : undefined;
const PX = 18;
const PT = 22;
const PB = 26;

export function WeightChartCard({ accent, data, periods, period, onPeriod, selectedIndex, onSelect, goal }: Props) {
  const { theme } = useAppTheme();
  const [w, setW] = useState(0);

  const selIdx = selectedIndex !== null && data[selectedIndex] ? selectedIndex : data.length - 1;
  const sel = data[selIdx];
  const prev = selIdx > 0 ? data[selIdx - 1] : undefined;
  const diff = sel && prev ? sel.weight - prev.weight : null;

  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
      <View style={styles.head}>
        <View style={[styles.iconBox, { backgroundColor: `${accent}1F` }]}>
          <Ionicons name="analytics-outline" size={17} color={accent} />
        </View>
        <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
          Evolução
        </Text>
      </View>

      <View style={[styles.segment, { backgroundColor: theme.cardSecondary, borderColor: theme.cardBorder }]}>
        {periods.map((p) => {
          const active = p === period;
          return (
            <Pressable
              key={p}
              onPress={() => onPeriod(p)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={[styles.segItem, active && { backgroundColor: theme.text }]}
            >
              <Text style={[styles.segText, { color: active ? theme.background : theme.textSecondary }]}>{p}</Text>
            </Pressable>
          );
        })}
      </View>

      {sel ? (
        <View style={styles.readout}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.readCap, { color: theme.textMuted }]} numberOfLines={1}>
              {sel.fullDate.toUpperCase()}
            </Text>
            <Text style={[styles.readVal, { color: theme.text }]}>
              {fmtKg(sel.weight)} <Text style={[styles.readUnit, { color: theme.textSecondary }]}>kg</Text>
            </Text>
            {sel.note ? (
              <Text style={[styles.readNote, { color: theme.textSecondary }]} numberOfLines={1}>
                {sel.note}
              </Text>
            ) : null}
          </View>
          {diff !== null ? <DiffPill diff={diff} /> : null}
        </View>
      ) : null}

      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ width: "100%", height: H }}>
        {data.length < 2 ? (
          <View style={styles.empty}>
            <Ionicons name="stats-chart-outline" size={26} color={theme.textMuted} />
            <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
              Adicione ao menos 2 registros para ver a curva.
            </Text>
          </View>
        ) : w > 0 ? (
          <Chart data={data} width={w} accent={accent} goal={goal} selIdx={selIdx} onSelect={onSelect} />
        ) : null}
      </View>
    </View>
  );
}

function DiffPill({ diff }: { diff: number }) {
  const { theme } = useAppTheme();
  const down = diff < 0;
  const same = Math.abs(diff) < 0.05;
  const color = same ? theme.textSecondary : down ? "#34C759" : "#FF6B6B";
  return (
    <View style={[styles.pill, { backgroundColor: same ? theme.cardSecondary : `${color}1F` }]}>
      <Text style={[styles.pillText, { color }]}>
        {same ? "±0,0" : `${down ? "−" : "+"}${fmtKg(Math.abs(diff))}`} kg
      </Text>
    </View>
  );
}

function Chart({
  data,
  width,
  accent,
  goal,
  selIdx,
  onSelect,
}: {
  data: WeightRecord[];
  width: number;
  accent: string;
  goal: number;
  selIdx: number;
  onSelect: (i: number) => void;
}) {
  const { theme } = useAppTheme();
  const ws = data.map((d) => d.weight);
  const min = Math.min(...ws, goal) - 0.5;
  const max = Math.max(...ws, goal) + 0.5;
  const range = max - min || 1;
  const x = (i: number) => PX + (i / (data.length - 1)) * (width - PX * 2);
  const y = (v: number) => PT + (1 - (v - min) / range) * (H - PT - PB);
  const pts = data.map((d, i) => ({ x: x(i), y: y(d.weight) }));
  const path = pts.map((p, i) => `${i ? "L" : "M"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const gy = y(goal);
  const showEvery = Math.ceil(data.length / 6);
  const last = data.length - 1;

  return (
    <View>
      <Svg width={width} height={H}>
        <Line x1={PX} y1={gy} x2={width - PX} y2={gy} stroke={theme.textMuted} strokeDasharray="3,5" strokeWidth={1} />
        <SvgText fontFamily={FONT} x={width - PX} y={gy - 6} fill={theme.textMuted} fontSize={10} fontWeight="700" textAnchor="end">
          {`META ${fmtKg(goal)}`}
        </SvgText>
        <Line x1={pts[selIdx].x} y1={PT - 6} x2={pts[selIdx].x} y2={H - PB} stroke={theme.cardBorder} strokeWidth={1} />
        <Path d={path} stroke={accent} strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
        {pts.map((p, i) => {
          const isSel = i === selIdx;
          const isLast = i === last;
          return (
            <Circle
              key={data[i].id}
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
              key={`l-${d.id}`}
              x={pts[i].x}
              y={H - 6}
              fill={i === selIdx ? theme.text : theme.textMuted}
              fontSize={10}
              fontWeight={i === selIdx ? "700" : "500"}
              textAnchor={i === 0 ? "start" : i === last ? "end" : "middle"}
            >
              {d.date}
            </SvgText>
          ) : null,
        )}
      </Svg>
      <View style={[StyleSheet.absoluteFill, { flexDirection: "row" }]}>
        {data.map((d, i) => (
          <Pressable
            key={`t-${d.id}`}
            style={{ flex: 1 }}
            onPress={() => onSelect(i)}
            accessibilityRole="button"
            accessibilityLabel={`${d.fullDate}, ${fmtKg(d.weight)} kg`}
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
  title: { fontSize: 17, fontWeight: "800", flex: 1 },
  segment: { flexDirection: "row", borderRadius: 999, borderWidth: 1, padding: 3 },
  segItem: { flex: 1, height: 34, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  segText: { fontSize: 13, fontWeight: "700" },
  readout: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 16, marginBottom: 4 },
  readCap: { fontSize: 10, fontWeight: "700", letterSpacing: 0.8 },
  readVal: { fontSize: 28, fontWeight: "800", letterSpacing: -0.5, marginTop: 2 },
  readUnit: { fontSize: 14, fontWeight: "700" },
  readNote: { fontSize: 12, fontWeight: "500", marginTop: 1 },
  pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  pillText: { fontSize: 12, fontWeight: "800" },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 20 },
  emptyText: { fontSize: 13, textAlign: "center" },
});
export { DiffPill };
