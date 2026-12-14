import React from "react";
import { GestureResponderEvent, Pressable, PressableProps, StyleProp, ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { motion } from "@/constants/design";
import { tapHaptic } from "./haptics";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Props = Omit<PressableProps, "style"> & { style?: StyleProp<ViewStyle>; haptic?: boolean };

/** Card ou botão que afunda levemente ao toque, com resposta tátil. Substitui TouchableOpacity em superfícies grandes. */
export function PressableScale({ style, haptic = true, onPressIn, onPressOut, onPress, children, ...rest }: Props) {
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <AnimatedPressable
      {...rest}
      onPressIn={(e: GestureResponderEvent) => {
        scale.value = withSpring(motion.pressScale, { damping: 18, stiffness: 320 });
        onPressIn?.(e);
      }}
      onPressOut={(e: GestureResponderEvent) => {
        scale.value = withSpring(1, { damping: 14, stiffness: 260 });
        onPressOut?.(e);
      }}
      onPress={(e: GestureResponderEvent) => {
        if (haptic) tapHaptic();
        onPress?.(e);
      }}
      style={[style, animated]}
    >
      {children as React.ReactNode}
    </AnimatedPressable>
  );
}
