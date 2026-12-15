import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useEffect, useRef } from "react";
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Achievement } from "@/services/achievements-logic";

type Props = {
  achievement: Achievement | null;
  color: string;
  onHide: () => void;
  onPress?: (achievement: Achievement) => void;
  durationMs?: number;
};

/** Banner "Nova conquista" que desce do topo, vibra e some sozinho. Respeita reduzir movimento. */
export function AchievementToast({ achievement, color, onHide, onPress, durationMs = 3600 }: Props) {
  const insets = useSafeAreaInsets();
  const progress = useRef(new Animated.Value(0)).current;
  const onHideRef = useRef(onHide);
  onHideRef.current = onHide;

  useEffect(() => {
    if (!achievement) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    AccessibilityInfo.announceForAccessibility?.(`Nova conquista: ${achievement.title}`);
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (cancelled) return;
        const show = reduce
          ? Animated.timing(progress, { toValue: 1, duration: 0, useNativeDriver: true })
          : Animated.timing(progress, { toValue: 1, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: true });
        show.start();
        timer = setTimeout(() => {
          Animated.timing(progress, { toValue: 0, duration: reduce ? 0 : 220, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(() => {
            if (!cancelled) onHideRef.current();
          });
        }, durationMs);
      });
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      progress.setValue(0);
    };
  }, [achievement, durationMs, progress]);

  if (!achievement) return null;

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.wrap,
        {
          top: insets.top + 8,
          opacity: progress,
          transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] }) }],
        },
      ]}
    >
      <Pressable
        onPress={() => onPress?.(achievement)}
        accessibilityRole="button"
        accessibilityLabel={`Nova conquista: ${achievement.title}. ${achievement.description}`}
        style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
      >
        <View style={[styles.badge, { backgroundColor: color }]}>
          <Ionicons name={achievement.icon} size={20} color="#FFFFFF" />
        </View>
        <View style={styles.texts}>
          <Text style={[styles.kicker, { color }]}>Nova conquista</Text>
          <Text style={styles.title} numberOfLines={1}>
            {achievement.title}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.5)" />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 16, right: 16, zIndex: 50 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#0E0E0E",
    borderColor: "rgba(255,255,255,0.10)",
    borderWidth: 1,
    borderRadius: 20,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  badge: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  texts: { flex: 1, gap: 2 },
  kicker: { fontSize: 12, fontWeight: "700", letterSpacing: 0.3, textTransform: "uppercase" },
  title: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
});

export default AchievementToast;
