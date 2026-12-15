import { Ionicons } from "@expo/vector-icons";
import React, { useState } from "react";
import { Image, ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { createThemedStyleSheet, getActiveBrandColor } from "@/services/theme-store";

const RED = getActiveBrandColor();
type IconName = React.ComponentProps<typeof Ionicons>["name"];
type Action = { label: string; icon: IconName; onPress: () => void };

type Props = {
  code: string;
  title: string;
  message: string;
  primary: Action;
  secondary?: Action;
  /** Detalhe técnico: só exibido em __DEV__, recolhível. */
  details?: string;
};

/** Tela de erro da marca: fundo escuro, logo, título curto, ação principal vermelha. */
export function ErrorScreen({ code, title, message, primary, secondary, details }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <View style={s.container}>
      <StatusBar barStyle="light-content" />
      <View style={s.content}>
        <Image
          source={require("@/assets/images/logotipo-white.png")}
          style={s.logo}
          resizeMode="contain"
          accessibilityLabel="DragonCorp"
        />

        <View style={s.codePill}>
          <Text style={s.codeText}>{code}</Text>
        </View>
        <Text style={s.title}>{title}</Text>
        <Text style={s.message}>{message}</Text>

        <View style={s.actions}>
          <TouchableOpacity style={s.primary} onPress={primary.onPress} activeOpacity={0.75} accessibilityRole="button">
            <Ionicons name={primary.icon} size={18} color="#FFFFFF" />
            <Text style={s.primaryText}>{primary.label}</Text>
          </TouchableOpacity>
          {secondary ? (
            <TouchableOpacity style={s.secondary} onPress={secondary.onPress} activeOpacity={0.75} accessibilityRole="button">
              <Ionicons name={secondary.icon} size={18} color="#FFFFFF" />
              <Text style={s.secondaryText}>{secondary.label}</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {__DEV__ && details ? (
          <View style={s.dev}>
            <TouchableOpacity
              style={s.devHead}
              onPress={() => setOpen((v) => !v)}
              activeOpacity={0.75}
              accessibilityState={{ expanded: open }}
            >
              <Ionicons name="code-slash-outline" size={15} color="#9A9A9A" />
              <Text style={s.devLabel}>Detalhe técnico (dev)</Text>
              <Ionicons name={open ? "chevron-up" : "chevron-down"} size={15} color="#9A9A9A" />
            </TouchableOpacity>
            {open ? (
              <ScrollView style={s.devBody} nestedScrollEnabled>
                <Text style={s.devText} selectable>
                  {details}
                </Text>
              </ScrollView>
            ) : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const s = createThemedStyleSheet({
  container: { flex: 1, backgroundColor: "#0A0A0A", justifyContent: "center", alignItems: "center", paddingHorizontal: 24 },
  content: { width: "100%", maxWidth: 400 },
  logo: { width: 160, height: 36, marginBottom: 40 },
  codePill: { alignSelf: "flex-start", backgroundColor: `${RED}1F`, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  codeText: { color: RED, fontSize: 11, fontWeight: "800", letterSpacing: 0.8 },
  title: { color: "#FFFFFF", fontSize: 30, fontWeight: "800", letterSpacing: -0.8, lineHeight: 35, marginTop: 14 },
  message: { color: "#A3A3A3", fontSize: 15, lineHeight: 22, marginTop: 10 },
  actions: { gap: 10, marginTop: 32 },
  primary: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, height: 52, borderRadius: 16, backgroundColor: RED },
  primaryText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  secondary: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 52,
    borderRadius: 16,
    backgroundColor: "#161616",
    borderWidth: 1,
    borderColor: "#262626",
  },
  secondaryText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  dev: { marginTop: 24, backgroundColor: "#121212", borderWidth: 1, borderColor: "#222222", borderRadius: 14 },
  devHead: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, height: 44 },
  devLabel: { flex: 1, color: "#9A9A9A", fontSize: 12, fontWeight: "700" },
  devBody: { maxHeight: 200, paddingHorizontal: 14, paddingBottom: 12 },
  devText: { color: "#C9C9C9", fontSize: 11, lineHeight: 16, fontFamily: "monospace" },
});
