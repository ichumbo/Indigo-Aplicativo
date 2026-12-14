import React, { useEffect } from "react";
import { DimensionValue, StyleProp, StyleSheet, View, ViewStyle } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { useAppTheme } from "@/hooks/use-app-theme";
import { radius, space } from "@/constants/design";

type BlockProps = { width?: DimensionValue; height?: number; rounded?: number; style?: StyleProp<ViewStyle> };

/** Bloco com pulso suave. Fica parado quando "reduzir movimento" está ativo no aparelho. */
export function SkeletonBlock({ width = "100%", height = 14, rounded = radius.sm, style }: BlockProps) {
  const { theme } = useAppTheme();
  const reduced = useReducedMotion();
  const opacity = useSharedValue(1);
  useEffect(() => {
    if (reduced) return;
    opacity.value = withRepeat(withTiming(0.45, { duration: 800 }), -1, true);
  }, [reduced, opacity]);
  const animated = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View
      style={[{ width, height, borderRadius: rounded, backgroundColor: theme.surfaceSecondary }, animated, style]}
    />
  );
}

export function SkeletonLine({ width = "100%", style }: { width?: DimensionValue; style?: StyleProp<ViewStyle> }) {
  return <SkeletonBlock width={width} height={12} style={style} />;
}

/** Card: título, duas linhas e área opcional de altura `height`. */
export function SkeletonCard({ height, style }: { height?: number; style?: StyleProp<ViewStyle> }) {
  const { theme } = useAppTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorderSubtle }, style]}>
      <SkeletonBlock width="45%" height={16} />
      <SkeletonLine width="90%" />
      <SkeletonLine width="70%" />
      {height ? <SkeletonBlock height={height} rounded={radius.md} /> : null}
    </View>
  );
}

/** Lista: linhas com avatar circular e duas linhas de texto. */
export function SkeletonList({ rows = 5, style }: { rows?: number; style?: StyleProp<ViewStyle> }) {
  const { theme } = useAppTheme();
  return (
    <View style={[styles.list, style]}>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={[styles.row, { backgroundColor: theme.card, borderColor: theme.cardBorderSubtle }]}>
          <SkeletonBlock width={44} height={44} rounded={radius.pill} />
          <View style={styles.rowText}>
            <SkeletonBlock width="60%" height={14} />
            <SkeletonLine width="85%" />
          </View>
        </View>
      ))}
    </View>
  );
}

/** Tela inteira (cabeçalho + cards ou lista). Substitui o spinner de carregamento da tela. */
export function SkeletonScreen({ variant = "cards", style }: { variant?: "cards" | "list"; style?: StyleProp<ViewStyle> }) {
  const { theme } = useAppTheme();
  return (
    <View
      style={[styles.screen, { backgroundColor: theme.background }, style]}
      accessibilityRole="progressbar"
      accessibilityLabel="Carregando"
    >
      <SkeletonBlock width="40%" height={14} />
      <SkeletonBlock width="70%" height={26} />
      {variant === "list" ? (
        <>
          <SkeletonBlock height={44} rounded={radius.md} />
          <SkeletonList rows={6} />
        </>
      ) : (
        <>
          <SkeletonCard height={96} />
          <View style={styles.pair}>
            <SkeletonCard style={styles.flex} />
            <SkeletonCard style={styles.flex} />
          </View>
          <SkeletonCard />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: space.lg, paddingTop: space.xxl + space.xl, gap: space.md },
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.lg, gap: space.sm },
  list: { gap: space.sm },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    padding: space.md,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  rowText: { flex: 1, gap: space.sm },
  pair: { flexDirection: "row", gap: space.md },
  flex: { flex: 1 },
});
