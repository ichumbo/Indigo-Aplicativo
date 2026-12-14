import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { PressScale } from "@/components/home-motion";

export type TrainerTodayHeroItem = {
  id: string;
  label: string;
  value: number;
  onPress: () => void;
};

type Props = {
  brandColor: string;
  dateLabel: string;
  activeStudents: number;
  pendingCount: number;
  urgentCount: number;
  items: TrainerTodayHeroItem[];
  onReview: () => void;
};

/** Hero "HOJE": cor da marca sólida, o que exige ação do personal agora. */
export function TrainerTodayHero({ brandColor, dateLabel, activeStudents, pendingCount, urgentCount, items, onReview }: Props) {
  const subtitle = pendingCount === 0
    ? "Nada pendente agora. Bom momento para planejar."
    : urgentCount > 0
    ? `${urgentCount} ${urgentCount === 1 ? "item com prioridade alta" : "itens com prioridade alta"}`
    : "Nenhuma urgência, só acompanhamento.";

  return (
    <View style={[styles.card, { backgroundColor: brandColor }]}>
      <View style={styles.topRow}>
        <Text style={styles.eyebrow}>HOJE · {dateLabel.toUpperCase()}</Text>
        <View style={styles.badge}>
          <Ionicons name="people" size={13} color="#FFFFFF" />
          <Text style={styles.badgeText}>
            {activeStudents} {activeStudents === 1 ? "ativo" : "ativos"}
          </Text>
        </View>
      </View>

      <Text style={styles.bigNumber}>
        {pendingCount}
        <Text style={styles.bigUnit}> {pendingCount === 1 ? "pendência" : "pendências"}</Text>
      </Text>
      <Text style={styles.subtitle}>{subtitle}</Text>

      <View style={styles.grid}>
        {items.map((item) => (
          <TouchableOpacity
            key={item.id}
            style={styles.block}
            onPress={item.onPress}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel={`${item.label}: ${item.value}`}
          >
            <Text style={[styles.blockValue, item.value === 0 && styles.blockValueMuted]}>{item.value}</Text>
            <Text style={styles.blockLabel} numberOfLines={2}>
              {item.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <PressScale style={styles.cta} onPress={onReview} accessibilityLabel="Revisar pendências">
        <Ionicons name={pendingCount ? "checkmark-done" : "list"} size={18} color={brandColor} />
        <Text style={[styles.ctaText, { color: brandColor }]}>
          {pendingCount ? "Revisar pendências" : "Ver central de atenção"}
        </Text>
      </PressScale>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 22, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 20, overflow: "hidden" },
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 12 },
  eyebrow: { color: "rgba(255,255,255,0.75)", fontSize: 11, fontWeight: "800", letterSpacing: 0.8, flexShrink: 1 },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.18)",
  },
  badgeText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  bigNumber: { color: "#FFFFFF", fontSize: 44, lineHeight: 50, fontWeight: "800", letterSpacing: -1 },
  bigUnit: { fontSize: 17, fontWeight: "700", letterSpacing: 0 },
  subtitle: { color: "rgba(255,255,255,0.85)", fontSize: 14, fontWeight: "600", marginTop: 2 },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 8, marginTop: 16 },
  block: { width: "48.5%", height: 74, borderRadius: 14, backgroundColor: "#0E0E0E", paddingHorizontal: 12, paddingVertical: 10, justifyContent: "space-between" },
  blockValue: { color: "#FFFFFF", fontSize: 22, fontWeight: "800", letterSpacing: -0.5 },
  blockValueMuted: { color: "rgba(255,255,255,0.45)" },
  blockLabel: { color: "rgba(255,255,255,0.75)", fontSize: 12, fontWeight: "600" },
  cta: {
    marginTop: 16,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    paddingVertical: 15,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  ctaText: { fontSize: 16, fontWeight: "800" },
});
