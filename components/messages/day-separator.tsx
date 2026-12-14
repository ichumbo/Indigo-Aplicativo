import { memo } from "react";
import { StyleSheet, Text, View } from "react-native";

import { useAppTheme } from "@/hooks/use-app-theme";

export const DaySeparator = memo(function DaySeparator({ label }: { label: string }) {
  const { theme } = useAppTheme();
  return (
    <View style={styles.wrap} accessibilityRole="header">
      <View style={[styles.pill, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
        <Text style={[styles.text, { color: theme.textSecondary }]}>{label}</Text>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { alignItems: "center", marginVertical: 14 },
  pill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4 },
  text: { fontSize: 11, fontWeight: "700", letterSpacing: 0.2 },
});
