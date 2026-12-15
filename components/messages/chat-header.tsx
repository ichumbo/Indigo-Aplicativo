import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { UserAvatar } from "@/components/user-avatar";
import { useAppTheme } from "@/hooks/use-app-theme";

type Props = {
  name: string;
  avatar?: string;
  role: string;
  status?: string;
  brand: string;
  onBack?: () => void;
  onWhatsApp?: () => void;
};

export function ChatHeader({ name, avatar, role, status = "Online", brand, onBack, onWhatsApp }: Props) {
  const { theme } = useAppTheme();
  return (
    <View style={[styles.row, { backgroundColor: theme.background, borderBottomColor: theme.cardBorder }]}>
      {onBack ? (
        <TouchableOpacity
          onPress={onBack}
          activeOpacity={0.75}
          hitSlop={10}
          style={[styles.iconBtn, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
          accessibilityRole="button"
          accessibilityLabel="Voltar para conversas"
        >
          <Ionicons name="chevron-back" size={18} color={theme.text} />
        </TouchableOpacity>
      ) : null}

      <View style={[styles.ring, { borderColor: brand }]}>
        <UserAvatar uri={avatar} name={name} size={32} />
        <View style={[styles.dot, { borderColor: theme.background }]} />
      </View>

      <View style={styles.textCol} accessible accessibilityLabel={`${name}, ${role}, ${status}`}>
        <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>{name}</Text>
        <Text style={[styles.meta, { color: theme.textMuted }]} numberOfLines={1}>{role}</Text>
      </View>

      {onWhatsApp ? (
        <TouchableOpacity
          onPress={onWhatsApp}
          activeOpacity={0.75}
          style={[styles.iconBtn, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
          accessibilityRole="button"
          accessibilityLabel="Abrir WhatsApp"
        >
          <Ionicons name="logo-whatsapp" size={17} color={theme.textSecondary} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  ring: { borderWidth: 2, borderRadius: 20, padding: 2 },
  dot: {
    position: "absolute",
    right: 1,
    bottom: 1,
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: 2,
    backgroundColor: "#22C55E",
  },
  textCol: { flex: 1, minWidth: 0 },
  name: { fontSize: 15, fontWeight: "800" },
  meta: { fontSize: 12, fontWeight: "500", marginTop: 1 },
});
