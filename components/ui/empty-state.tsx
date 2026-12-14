import React from "react";
import { StyleProp, StyleSheet, Text, View, ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAppTheme } from "@/hooks/use-app-theme";
import { radius, space, type } from "@/constants/design";
import { PressableScale } from "./pressable-scale";

type IconName = keyof typeof Ionicons.glyphMap;
export type EmptyStateAction = { label: string; onPress: () => void; icon?: IconName };

type Props = {
  icon: IconName;
  title: string;
  text?: string;
  action?: EmptyStateAction;
  style?: StyleProp<ViewStyle>;
};

/** Estado vazio padrão: ícone na cor da marca, título, texto curto e ação opcional. */
export function EmptyState({ icon, title, text, action, style }: Props) {
  const { theme } = useAppTheme();
  return (
    <View style={[styles.wrap, style]}>
      <View style={[styles.iconCircle, { backgroundColor: theme.primarySoft }]}>
        <Ionicons name={icon} size={28} color={theme.primary} />
      </View>
      <Text style={[styles.title, { color: theme.text }]} accessibilityRole="header">
        {title}
      </Text>
      {text ? <Text style={[styles.text, { color: theme.textSecondary }]}>{text}</Text> : null}
      {action ? (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={action.label}
          onPress={action.onPress}
          style={[styles.button, { backgroundColor: theme.primary }]}
        >
          {action.icon ? <Ionicons name={action.icon} size={18} color={theme.onPrimary} /> : null}
          <Text style={[styles.buttonText, { color: theme.onPrimary }]}>{action.label}</Text>
        </PressableScale>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", justifyContent: "center", paddingVertical: space.xl, paddingHorizontal: space.lg, gap: space.sm },
  iconCircle: { width: 64, height: 64, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", marginBottom: space.xs },
  title: { ...type.title, textAlign: "center" },
  text: { ...type.body, textAlign: "center", maxWidth: 320 },
  button: {
    marginTop: space.md,
    minHeight: 44,
    paddingHorizontal: space.xl,
    borderRadius: radius.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
  },
  buttonText: { fontSize: 15, fontWeight: "800" },
});
