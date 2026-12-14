import React from "react";
import { StyleProp, ViewStyle } from "react-native";
import Animated, { FadeInDown, ReduceMotion } from "react-native-reanimated";
import { motion } from "@/constants/design";

/** Entrada suave de blocos da tela, em cascata pelo índice. Respeita "reduzir movimento" do aparelho. */
export function Enter({ index = 0, style, children }: { index?: number; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  return (
    <Animated.View
      style={style}
      entering={FadeInDown.duration(motion.enterMs)
        .delay(Math.min(index, 8) * motion.staggerMs)
        .reduceMotion(ReduceMotion.System)}
    >
      {children}
    </Animated.View>
  );
}
