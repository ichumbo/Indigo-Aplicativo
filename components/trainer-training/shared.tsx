import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

import type { useAppTheme } from "@/hooks/use-app-theme";

export type AppTheme = ReturnType<typeof useAppTheme>["theme"];

/** Cabeçalho padrão da aba Treinos do personal: voltar, título e ação principal. */
export function TrainerTrainingHeader({
  title,
  subtitle,
  topInset,
  horizontalPadding,
  brandColor,
  theme,
  onBack,
  onAdd,
  addLabel,
}: {
  title: string;
  subtitle?: string;
  topInset: number;
  horizontalPadding: number;
  brandColor: string;
  theme: AppTheme;
  onBack?: () => void;
  onAdd: () => void;
  addLabel: string;
}) {
  return (
    <View style={[sharedStyles.header, { paddingTop: topInset, paddingHorizontal: horizontalPadding }]}>
      {onBack ? (
      <TouchableOpacity
        style={[sharedStyles.headerButton, { backgroundColor: theme.cardSecondary, borderColor: theme.cardBorder }]}
        onPress={onBack}
        activeOpacity={0.75}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Voltar"
      >
        <Ionicons name="chevron-back" size={20} color={theme.text} />
      </TouchableOpacity>
      ) : null}
      <View style={sharedStyles.headerCopy}>
        <Text style={[sharedStyles.headerTitle, { color: theme.text }]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={sharedStyles.headerSubtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      <TouchableOpacity
        style={[sharedStyles.headerButton, { backgroundColor: brandColor, borderColor: brandColor }]}
        onPress={onAdd}
        activeOpacity={0.75}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={addLabel}
      >
        <Ionicons name="add" size={20} color="#FFFFFF" />
      </TouchableOpacity>
    </View>
  );
}

/** Ícone em quadrado 34px com fundo translúcido da cor. */
export function IconTile({ name, color, size = 34 }: { name: keyof typeof Ionicons.glyphMap; color: string; size?: number }) {
  return (
    <View style={[sharedStyles.iconTile, { width: size, height: size, backgroundColor: `${color}1F` }]}>
      <Ionicons name={name} size={Math.round(size * 0.5)} color={color} />
    </View>
  );
}

export function SectionLabel({ children, right }: { children: string; right?: string }) {
  return (
    <View style={sharedStyles.sectionRow}>
      <Text style={sharedStyles.sectionLabel}>{children}</Text>
      {right ? <Text style={sharedStyles.sectionRight}>{right}</Text> : null}
    </View>
  );
}

export const sharedStyles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingBottom: 12,
  },
  headerButton: {
    width: 40,
    height: 40,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  headerCopy: { flex: 1, minWidth: 0 },
  headerTitle: { fontSize: 20, fontWeight: "800", letterSpacing: -0.3 },
  headerSubtitle: { color: "#8A8A8A", fontSize: 12, fontWeight: "600", marginTop: 1 },
  iconTile: { borderRadius: 10, alignItems: "center", justifyContent: "center" },
  sectionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 18,
    marginBottom: 10,
  },
  sectionLabel: { color: "#8A8A8A", fontSize: 11, fontWeight: "800", letterSpacing: 1.2, textTransform: "uppercase" },
  sectionRight: { color: "#6B6B6B", fontSize: 12, fontWeight: "700" },
});
