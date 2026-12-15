import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import React from "react";
import { ImageSourcePropType, StyleSheet, Text, View } from "react-native";

import type { ThemeColors } from "@/services/theme-store";

type Props = {
  color: string;
  onColor: string;
  businessName: string;
  logoSource: ImageSourcePropType;
  theme: ThemeColors;
};

/** Mini mock da home do aluno: muda ao vivo conforme a cor escolhida. */
export function BrandPreview({ color, onColor, businessName, logoSource, theme }: Props) {
  const tabs: { icon: keyof typeof Ionicons.glyphMap; active?: boolean }[] = [
    { icon: "home", active: true },
    { icon: "barbell-outline" },
    { icon: "stats-chart-outline" },
    { icon: "person-outline" },
  ];
  return (
    <View
      style={[styles.frame, { backgroundColor: theme.background, borderColor: theme.cardBorder }]}
      accessibilityLabel="Prévia do app do aluno"
    >
      <View style={styles.header}>
        <Image source={logoSource as any} style={styles.logo} contentFit="contain" />
        <Text numberOfLines={1} style={[styles.brand, { color: theme.text }]}>{businessName || "DragonCorp"}</Text>
        <View style={[styles.pill, { backgroundColor: `${color}1F`, borderColor: `${color}55` }]}>
          <Text style={[styles.pillText, { color }]}>Semana 3</Text>
        </View>
      </View>

      <View style={[styles.hero, { backgroundColor: color }]}>
        <Text style={[styles.heroKicker, { color: onColor, opacity: 0.8 }]}>TREINO DE HOJE</Text>
        <Text style={[styles.heroTitle, { color: onColor }]}>Treino A · Superiores</Text>
        <View style={[styles.cta, { backgroundColor: onColor }]}>
          <Text style={[styles.ctaText, { color }]}>Começar treino</Text>
        </View>
      </View>

      <View style={[styles.row, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
        <View style={[styles.iconBox, { backgroundColor: `${color}1F` }]}>
          <Ionicons name="water-outline" size={17} color={color} />
        </View>
        <Text style={[styles.rowText, { color: theme.text }]}>Hidratação</Text>
        <Text style={[styles.rowValue, { color }]}>1,2 L</Text>
      </View>

      <View style={[styles.tabbar, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
        {tabs.map((t) => (
          <Ionicons key={t.icon} name={t.icon} size={18} color={t.active ? color : theme.textSecondary} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { borderRadius: 22, borderWidth: 1, padding: 12, gap: 10 },
  header: { flexDirection: "row", alignItems: "center", gap: 8 },
  logo: { width: 26, height: 26 },
  brand: { flex: 1, fontSize: 14, fontWeight: "800" },
  pill: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 4 },
  pillText: { fontSize: 11, fontWeight: "800" },
  hero: { borderRadius: 18, padding: 14, gap: 6 },
  heroKicker: { fontSize: 10, fontWeight: "800", letterSpacing: 1 },
  heroTitle: { fontSize: 17, fontWeight: "900" },
  cta: { alignSelf: "flex-start", borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7, marginTop: 4 },
  ctaText: { fontSize: 12, fontWeight: "900" },
  row: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 18, borderWidth: 1, padding: 10 },
  iconBox: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  rowText: { flex: 1, fontSize: 13, fontWeight: "700" },
  rowValue: { fontSize: 13, fontWeight: "900" },
  tabbar: { flexDirection: "row", justifyContent: "space-around", borderRadius: 18, borderWidth: 1, paddingVertical: 10 },
});
