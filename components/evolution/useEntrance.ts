import { useEffect, useState } from "react";
import { AccessibilityInfo, Animated } from "react-native";

/** Fade + slide de 14px na entrada, com atraso por índice. Respeita "reduzir movimento". */
export function useEntrance(index = 0) {
  const [progress] = useState(() => new Animated.Value(0));
  const [translateY] = useState(() => progress.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }));

  useEffect(() => {
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (cancelled) return;
        if (reduce) {
          progress.setValue(1);
          return;
        }
        Animated.timing(progress, {
          toValue: 1,
          duration: 420,
          delay: Math.min(index, 8) * 70,
          useNativeDriver: true,
        }).start();
      });
    return () => {
      cancelled = true;
    };
  }, [index, progress]);

  return {
    opacity: progress,
    transform: [{ translateY }],
  };
}
