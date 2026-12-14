import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { useAppTheme } from "@/hooks/use-app-theme";

type Props = { brand: string; pending: number; onPress: () => void };

/** Atalho do personal para o hub de Feedbacks (antes era uma aba própria). */
export function FeedbackShortcut({ brand, pending, onPress }: Props) {
  const { theme } = useAppTheme();
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityLabel={`Feedbacks dos alunos${pending ? `, ${pending} pendentes` : ""}`}
      style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
    >
      <View style={[styles.icon, { backgroundColor: `${brand}1F` }]}>
        <Ionicons name="chatbubble-ellipses-outline" size={18} color={brand} />
      </View>
      <View style={styles.text}>
        <Text style={[styles.title, { color: theme.text }]}>Feedbacks dos alunos</Text>
        <Text style={[styles.hint, { color: theme.textSecondary }]} numberOfLines={1}>
          {pending ? `${pending} aguardando sua resposta` : "Tudo respondido"}
        </Text>
      </View>
      {pending > 0 ? (
        <View style={[styles.badge, { backgroundColor: brand }]}>
          <Text style={styles.badgeText}>{pending > 99 ? "99+" : pending}</Text>
        </View>
      ) : null}
      <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 20, borderWidth: 1 },
  icon: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  text: { flex: 1, minWidth: 0 },
  title: { fontSize: 15, fontWeight: "800" },
  hint: { fontSize: 12, marginTop: 2 },
  badge: { minWidth: 22, height: 22, borderRadius: 999, paddingHorizontal: 7, alignItems: "center", justifyContent: "center" },
  badgeText: { color: "#fff", fontSize: 11, fontWeight: "800", fontVariant: ["tabular-nums"] },
});
