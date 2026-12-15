import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { useAppTheme } from "@/hooks/use-app-theme";

type IconName = keyof typeof Ionicons.glyphMap;

const WHITE_SOFT = "rgba(255,255,255,0.18)";
const WHITE_TEXT = "rgba(255,255,255,0.75)";

export function TrainerProfileHero({
  color,
  avatar,
  name,
  professionalId,
  email,
  pills,
  onEditIdentity,
  onLogout,
}: {
  color: string;
  avatar?: string | null;
  name: string;
  professionalId?: string;
  email: string;
  pills: { icon: IconName; label: string }[];
  onEditIdentity: () => void;
  onLogout: () => void;
}) {
  return (
    <View style={[s.hero, { backgroundColor: color }]}>
      <View style={s.top}>
        <Text style={s.eyebrow}>PERFIL DO PERSONAL</Text>
        <View style={s.actions}>
          <TouchableOpacity style={s.iconBtn} onPress={onEditIdentity} activeOpacity={0.75} accessibilityLabel="Personalizar identidade">
            <Ionicons name="color-palette-outline" size={18} color="#fff" />
          </TouchableOpacity>
          <TouchableOpacity style={s.iconBtn} onPress={onLogout} activeOpacity={0.75} accessibilityLabel="Sair">
            <Ionicons name="log-out-outline" size={18} color="#fff" />
          </TouchableOpacity>
        </View>
      </View>

      <View style={s.identity}>
        <TouchableOpacity style={s.ring} onPress={onEditIdentity} activeOpacity={0.75} accessibilityLabel="Editar foto">
          <View style={s.inner}>
            {avatar ? <Image source={{ uri: avatar }} style={s.img} /> : <Ionicons name="person" size={34} color={color} />}
          </View>
          <View style={[s.editBadge, { borderColor: color }]}>
            <Ionicons name="camera" size={12} color={color} />
          </View>
        </TouchableOpacity>
        <View style={s.nameCol}>
          <Text style={s.name} numberOfLines={2}>
            {name}
          </Text>
          {professionalId ? (
            <Text style={s.cref} numberOfLines={1}>
              {professionalId}
            </Text>
          ) : null}
          <Text style={s.email} numberOfLines={1}>
            {email}
          </Text>
        </View>
      </View>

      {pills.length ? (
        <View style={s.pills}>
          {pills.map((p) => (
            <View key={p.label} style={s.pill}>
              <Ionicons name={p.icon} size={12} color="#fff" />
              <Text style={s.pillText} numberOfLines={1}>
                {p.label}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

export function TrainerStatGrid({
  color,
  stats,
}: {
  color: string;
  stats: { icon: IconName; label: string; value: number; onPress?: () => void }[];
}) {
  const { theme } = useAppTheme();
  return (
    <View style={s.grid}>
      {stats.map((st) => (
        <TouchableOpacity
          key={st.label}
          style={[s.tile, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
          onPress={st.onPress}
          disabled={!st.onPress}
          activeOpacity={0.75}
        >
          <View style={[s.iconSquare, { backgroundColor: `${color}1F` }]}>
            <Ionicons name={st.icon} size={17} color={color} />
          </View>
          <View>
            <Text style={[s.tileValue, { color: theme.text }]} numberOfLines={1}>
              {st.value}
            </Text>
            <Text style={[s.tileLabel, { color: theme.textSecondary }]} numberOfLines={1}>
              {st.label}
            </Text>
          </View>
        </TouchableOpacity>
      ))}
    </View>
  );
}

export function TrainerPlanCard({
  color,
  isPro,
  planLabel,
  detail,
  actionLabel,
  onPress,
}: {
  color: string;
  isPro: boolean;
  planLabel: string;
  detail: string;
  actionLabel: string;
  onPress: () => void;
}) {
  const { theme } = useAppTheme();
  return (
    <TouchableOpacity
      style={[s.plan, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
      onPress={onPress}
      activeOpacity={0.75}
    >
      <View style={[s.iconSquare, { backgroundColor: `${color}1F` }]}>
        <Ionicons name={isPro ? "sparkles-outline" : "card-outline"} size={17} color={color} />
      </View>
      <View style={s.planText}>
        <Text style={[s.planLabel, { color: theme.textSecondary }]}>Assinatura</Text>
        <Text style={[s.planTitle, { color: theme.text }]} numberOfLines={1}>
          {planLabel}
        </Text>
        <Text style={[s.planDetail, { color: theme.textSecondary }]} numberOfLines={2}>
          {detail}
        </Text>
      </View>
      <View style={[s.planBtn, isPro ? { backgroundColor: `${color}1F` } : { backgroundColor: color }]}>
        <Text style={[s.planBtnText, { color: isPro ? color : "#fff" }]} numberOfLines={1}>
          {actionLabel}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

const s = StyleSheet.create({
  hero: { borderRadius: 22, padding: 20, gap: 16 },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  eyebrow: { color: WHITE_TEXT, fontSize: 11, fontWeight: "700", letterSpacing: 0.8 },
  actions: { flexDirection: "row", gap: 8 },
  iconBtn: { width: 36, height: 36, borderRadius: 12, backgroundColor: WHITE_SOFT, alignItems: "center", justifyContent: "center" },
  identity: { flexDirection: "row", alignItems: "center", gap: 14 },
  ring: { width: 84, height: 84, borderRadius: 42, borderWidth: 3, borderColor: "#fff", padding: 3 },
  inner: { flex: 1, borderRadius: 40, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", overflow: "hidden" },
  img: { width: "100%", height: "100%" },
  editBadge: {
    position: "absolute",
    right: -4,
    bottom: -2,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#fff",
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  nameCol: { flex: 1, minWidth: 0 },
  name: { color: "#fff", fontSize: 24, fontWeight: "800", lineHeight: 28 },
  cref: { color: "#fff", fontSize: 13, fontWeight: "700", marginTop: 4 },
  email: { color: WHITE_TEXT, fontSize: 12, fontWeight: "600", marginTop: 2 },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  pill: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: WHITE_SOFT, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, maxWidth: "100%" },
  pillText: { color: "#fff", fontSize: 12, fontWeight: "700", flexShrink: 1 },

  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 10 },
  tile: { width: "48.5%", height: 112, borderWidth: 1, borderRadius: 20, padding: 14, justifyContent: "space-between" },
  iconSquare: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  tileValue: { fontSize: 26, fontWeight: "800" },
  tileLabel: { fontSize: 12, fontWeight: "600", marginTop: 1 },

  plan: { flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1, borderRadius: 20, padding: 14 },
  planText: { flex: 1, minWidth: 0 },
  planLabel: { fontSize: 12, fontWeight: "600" },
  planTitle: { fontSize: 16, fontWeight: "800", marginTop: 1 },
  planDetail: { fontSize: 12, marginTop: 2, lineHeight: 16 },
  planBtn: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
  planBtnText: { fontSize: 12, fontWeight: "800" },
});
