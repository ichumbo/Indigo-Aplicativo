import { Ionicons } from "@expo/vector-icons";
import { Alert, Linking, Platform, Share, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import type { ThemeColors } from "@/services/theme-store";

export type IoniconName = keyof typeof Ionicons.glyphMap;

export function notify(title: string, message: string) {
  if (Platform.OS === "web") {
    globalThis.alert?.(`${title}\n\n${message}`);
    return;
  }
  Alert.alert(title, message);
}

export async function openExternal(url: string | null | undefined, failMessage = "Não foi possível abrir este contato.") {
  if (!url) {
    notify("Contato indisponível", failMessage);
    return;
  }
  try {
    await Linking.openURL(url);
  } catch {
    notify("Contato indisponível", failMessage);
  }
}

/** Copia no web; no app (sem expo-clipboard instalado) abre a folha de compartilhar, que tem "Copiar". */
export async function copyText(text: string): Promise<"copied" | "shared"> {
  const clipboard = (globalThis as { navigator?: { clipboard?: { writeText?: (v: string) => Promise<void> } } }).navigator?.clipboard;
  if (Platform.OS === "web" && clipboard?.writeText) {
    await clipboard.writeText(text);
    return "copied";
  }
  await Share.share({ message: text });
  return "shared";
}

export function whatsappShareUrl(message: string) {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export function IconSquare({ icon, color }: { icon: IoniconName; color: string }) {
  return (
    <View style={[styles.iconSquare, { backgroundColor: `${color}1F` }]}>
      <Ionicons name={icon} size={17} color={color} />
    </View>
  );
}

export function PillRail<T extends string>({
  options,
  active,
  onChange,
  color,
  theme,
}: {
  options: { id: T; label: string }[];
  active: T;
  onChange: (value: T) => void;
  color: string;
  theme: ThemeColors;
}) {
  return (
    <View style={styles.rail}>
      {options.map((option) => {
        const isActive = option.id === active;
        return (
          <TouchableOpacity
            key={option.id}
            activeOpacity={0.75}
            onPress={() => onChange(option.id)}
            style={[styles.pill, { borderColor: theme.cardBorder }, isActive && { backgroundColor: color, borderColor: color }]}
            accessibilityRole="button"
            accessibilityState={{ selected: isActive }}
          >
            <Text style={[styles.pillText, { color: isActive ? "#FFFFFF" : theme.textSecondary }]} numberOfLines={1}>
              {option.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  iconSquare: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  rail: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  pill: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 14, height: 34, justifyContent: "center" },
  pillText: { fontSize: 13, fontWeight: "700" },
});
