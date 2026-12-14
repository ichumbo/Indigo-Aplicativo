import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";

import { PressScale } from "@/components/home-motion";

type Props = {
  accent: string;
  label: string;
  consumed: number;
  target: number;
  onAdd: (ml: number) => void;
  onCustom: () => void;
};

const BASE = "#0A5BD3";
const WATER = "#2F8CFF";
const WAVE_H = 14;

/** Camada de água que sobe até o % do dia, com onda suave no topo. */
function WaterFill({ pct }: { pct: number }) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  const level = useState(() => new Animated.Value(0))[0];
  const drift = useState(() => new Animated.Value(0))[0];
  const [reduce, setReduce] = useState(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduce).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (reduce) {
      level.setValue(pct);
      return;
    }
    Animated.spring(level, { toValue: pct, useNativeDriver: true, speed: 6, bounciness: 4 }).start();
  }, [pct, reduce, level]);

  useEffect(() => {
    if (reduce) return;
    const loop = Animated.loop(
      Animated.timing(drift, { toValue: 1, duration: 5200, easing: Easing.linear, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [reduce, drift]);

  const { w, h } = box;
  const waveW = w * 2;
  let d = "";
  if (w > 0) {
    const seg = w / 2;
    d = `M 0 ${WAVE_H / 2}`;
    for (let x = 0; x < waveW; x += seg) {
      d += ` Q ${x + seg / 4} 0 ${x + seg / 2} ${WAVE_H / 2} T ${x + seg} ${WAVE_H / 2}`;
    }
    d += ` L ${waveW} ${WAVE_H} L 0 ${WAVE_H} Z`;
  }

  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
    >
      {h > 0 ? (
        <Animated.View
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: 0,
            height: h + WAVE_H,
            transform: [
              {
                translateY: level.interpolate({
                  inputRange: [0, 100],
                  outputRange: [h, -WAVE_H / 2],
                  extrapolate: "clamp",
                }),
              },
            ],
          }}
        >
          <Animated.View
            style={{
              width: waveW,
              height: WAVE_H,
              transform: [{ translateX: drift.interpolate({ inputRange: [0, 1], outputRange: [0, -w] }) }],
            }}
          >
            <Svg width={waveW} height={WAVE_H}>
              <Path d={d} fill={WATER} />
            </Svg>
          </Animated.View>
          <View style={{ flex: 1, backgroundColor: WATER, marginTop: -1 }} />
        </Animated.View>
      ) : null}
    </View>
  );
}

const fmt = (n: number) => n.toLocaleString("pt-BR");

/** Hero azul com água que sobe conforme o %: total do dia, %, quanto falta, gomos de 250 ml e atalhos. */
export function HydrationHero({ label, consumed, target, onAdd, onCustom }: Props) {
  const safe = Math.max(1, target);
  const pct = Math.min(100, Math.max(0, Math.round((consumed / safe) * 100)));
  const left = Math.max(0, target - consumed);
  const segments = Math.max(4, Math.min(16, Math.round(safe / 250)));
  const filled = Math.min(segments, Math.floor((consumed / safe) * segments));
  const done = pct >= 100;

  return (
    <View style={styles.hero}>
      <WaterFill pct={pct} />
      <View style={styles.topRow}>
        <Text style={styles.eyebrow} numberOfLines={1}>
          {label.toUpperCase()}
        </Text>
        <Text style={styles.eyebrow}>{pct}%</Text>
      </View>

      <View style={styles.valueRow}>
        <Text style={styles.value} numberOfLines={1} adjustsFontSizeToFit>
          {fmt(consumed)}
        </Text>
        <Text style={styles.unit} numberOfLines={1}>
          / {fmt(target)} ml
        </Text>
      </View>

      <View style={styles.chipRow}>
        <View style={styles.chip}>
          <Ionicons name={done ? "checkmark" : "water-outline"} size={13} color="#fff" />
          <Text style={styles.chipText} numberOfLines={1}>
            {done ? "Meta batida" : `Faltam ${fmt(left)} ml`}
          </Text>
        </View>
      </View>

      <View style={styles.segments} accessible accessibilityLabel={`${filled} de ${segments} copos de 250 ml`}>
        {Array.from({ length: segments }, (_, i) => (
          <View key={i} style={[styles.seg, { backgroundColor: i < filled ? "#fff" : "rgba(0,0,0,0.28)" }]} />
        ))}
      </View>
      <Text style={styles.segCap}>
        {filled} DE {segments} COPOS DE 250 ML
      </Text>

      <View style={styles.actions}>
        {[250, 500].map((ml) => (
          <View key={ml} style={{ flex: 1 }}>
            <PressScale style={styles.btn} onPress={() => onAdd(ml)} accessibilityLabel={`Adicionar ${ml} ml`}>
              <Text style={styles.btnText} numberOfLines={1}>
                +{ml} ml
              </Text>
            </PressScale>
          </View>
        ))}
        <PressScale style={styles.btnDark} onPress={onCustom} accessibilityLabel="Adicionar outra quantidade">
          <Ionicons name="add" size={22} color="#fff" />
        </PressScale>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: 22, padding: 20, marginBottom: 14, backgroundColor: BASE, overflow: "hidden" },
  topRow: { flexDirection: "row", justifyContent: "space-between", gap: 12 },
  eyebrow: { color: "rgba(255,255,255,0.75)", fontSize: 11, fontWeight: "700", letterSpacing: 0.8, flexShrink: 1 },
  valueRow: { flexDirection: "row", alignItems: "flex-end", marginTop: 6, gap: 6 },
  value: { color: "#fff", fontSize: 52, fontWeight: "800", letterSpacing: -1.5, lineHeight: 58, flexShrink: 1 },
  unit: { color: "rgba(255,255,255,0.85)", fontSize: 18, fontWeight: "700", marginBottom: 9 },
  chipRow: { flexDirection: "row", marginTop: 6 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#0E0E0E",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  chipText: { color: "#fff", fontSize: 12, fontWeight: "700" },
  segments: { flexDirection: "row", gap: 5, marginTop: 20 },
  seg: { flex: 1, height: 10, borderRadius: 999 },
  segCap: { color: "rgba(255,255,255,0.75)", fontSize: 10, fontWeight: "700", letterSpacing: 0.8, marginTop: 8 },
  actions: {
    flexDirection: "row",
    gap: 8,
    marginTop: 18,
    backgroundColor: "#0E0E0E",
    borderRadius: 16,
    padding: 8,
  },
  btn: { height: 46, borderRadius: 12, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  btnText: { color: "#0E0E0E", fontSize: 15, fontWeight: "800" },
  btnDark: {
    width: 52,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
    alignItems: "center",
    justifyContent: "center",
  },
});
