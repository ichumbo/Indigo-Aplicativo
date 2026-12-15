import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from "react-native";
import {
  formatRestClock,
  getRestProgress,
  REST_ADJUST_STEP_SECONDS,
  RestTimerState,
} from "@/services/rest-timer-service";

type Props = {
  timer: RestTimerState;
  remainingMs: number;
  now: number;
  brandColor: string;
  nextTitle?: string;
  nextDetail?: string;
  bottomOffset: number;
  horizontalPadding: number;
  onAdjust: (deltaSeconds: number) => void;
  onSkip: () => void;
};

export function RestTimerBar({
  timer,
  remainingMs,
  now,
  brandColor,
  nextTitle,
  nextDetail,
  bottomOffset,
  horizontalPadding,
  onAdjust,
  onSkip,
}: Props) {
  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduceMotion);
    return () => sub.remove();
  }, []);

  const clock = formatRestClock(remainingMs);
  const progress = getRestProgress(timer, now);
  // Com reduce motion a barra anda em degraus de 5% em vez de a cada tick.
  const shownProgress = reduceMotion ? Math.ceil(progress * 20) / 20 : progress;

  return (
    <View
      style={[styles.wrap, { bottom: bottomOffset, paddingHorizontal: horizontalPadding }]}
      pointerEvents="box-none"
    >
      <View style={styles.card} accessibilityRole="timer" accessibilityLabel={`Descanso: ${clock.minutes} minutos e ${clock.seconds} segundos`}>
        <View style={styles.topRow}>
          <View style={[styles.iconBox, { backgroundColor: `${brandColor}1F` }]}>
            <Ionicons name="timer-outline" size={18} color={brandColor} />
          </View>
          <View style={styles.labelCol}>
            <Text style={styles.eyebrow}>Descanso</Text>
            <Text style={styles.next} numberOfLines={1}>
              {nextTitle ? `Próxima: ${nextTitle}` : "Última série do exercício"}
            </Text>
            {nextDetail ? <Text style={styles.nextDetail} numberOfLines={1}>{nextDetail}</Text> : null}
          </View>
          <Text style={styles.clock}>
            {clock.minutes}:{clock.seconds}
            <Text style={styles.clockUnit}> min</Text>
          </Text>
        </View>

        <View style={styles.track}>
          <View style={[styles.fill, { width: `${shownProgress * 100}%`, backgroundColor: brandColor }]} />
        </View>

        <View style={styles.actions}>
          <Pressable
            style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
            onPress={() => onAdjust(-REST_ADJUST_STEP_SECONDS)}
            accessibilityRole="button"
            accessibilityLabel="Diminuir 15 segundos"
          >
            <Text style={styles.pillText}>−15s</Text>
          </Pressable>
          <Pressable
            style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
            onPress={() => onAdjust(REST_ADJUST_STEP_SECONDS)}
            accessibilityRole="button"
            accessibilityLabel="Adicionar 15 segundos"
          >
            <Text style={styles.pillText}>+15s</Text>
          </Pressable>
          <Pressable
            style={({ pressed }) => [styles.pill, styles.skip, { backgroundColor: brandColor }, pressed && styles.pressed]}
            onPress={onSkip}
            accessibilityRole="button"
            accessibilityLabel="Pular descanso"
          >
            <Text style={[styles.pillText, styles.skipText]}>Pular</Text>
            <Ionicons name="play-skip-forward" size={14} color="#FFFFFF" />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 0, right: 0 },
  card: {
    backgroundColor: "#0E0E0E",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#262626",
    padding: 14,
    gap: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 10,
  },
  topRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  iconBox: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  labelCol: { flex: 1, minWidth: 0 },
  eyebrow: { color: "#A3A3A3", fontSize: 11, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase" },
  next: { color: "#FFFFFF", fontSize: 14, fontWeight: "700", marginTop: 2 },
  nextDetail: { color: "#A3A3A3", fontSize: 12, marginTop: 1 },
  clock: { color: "#FFFFFF", fontSize: 34, fontWeight: "800", fontVariant: ["tabular-nums"], letterSpacing: -0.5 },
  clockUnit: { color: "#A3A3A3", fontSize: 13, fontWeight: "600", letterSpacing: 0 },
  track: { height: 6, borderRadius: 999, backgroundColor: "#262626", overflow: "hidden" },
  fill: { height: "100%", borderRadius: 999 },
  actions: { flexDirection: "row", gap: 8 },
  pill: {
    flex: 1,
    minHeight: 40,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#2E2E2E",
    backgroundColor: "#1A1A1A",
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 6,
  },
  skip: { borderColor: "transparent", flex: 1.3 },
  pillText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700", fontVariant: ["tabular-nums"] },
  skipText: { color: "#FFFFFF" },
  pressed: { opacity: 0.75 },
});
