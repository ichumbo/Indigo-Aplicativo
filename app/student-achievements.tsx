import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { router, useFocusEffect } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HomeReveal } from "@/components/home-motion";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useCurrentSession } from "@/hooks/use-current-session";
import { useTrainerBranding } from "@/hooks/use-trainer-branding";
import { MONTH_NAMES } from "@/services/activity-calendar-service";
import {
  type Achievement,
  type AchievementsSummary,
  getSeenAchievementIds,
  isRecentRecord,
  loadAchievementsSummary,
  markAchievementsSeen,
} from "@/services/achievements-service";

const GRID_GAP = 10;
const H_PAD = 20;
const MAX_WIDTH = 720;

function shortDate(key?: string) {
  if (!key) return "";
  const [y, m, d] = key.split("-").map(Number);
  return `${d} de ${MONTH_NAMES[m - 1]?.slice(0, 3).toLowerCase()} ${y}`;
}

function formatLoad(load: number, unit: string) {
  return `${Number.isInteger(load) ? load : load.toFixed(1).replace(".", ",")} ${unit}`;
}

function Badge({
  item,
  width,
  color,
  isNew,
  onPress,
  theme,
}: {
  item: Achievement;
  width: number;
  color: string;
  isNew: boolean;
  onPress: (a: Achievement) => void;
  theme: ReturnType<typeof useAppTheme>["theme"];
}) {
  const pct = Math.min(1, item.progress / item.target);
  return (
    <Pressable
      onPress={() => onPress(item)}
      accessibilityRole="button"
      accessibilityLabel={`${item.title}, ${item.unlocked ? "desbloqueada" : `${item.progress} de ${item.target}`}${isNew ? ", nova" : ""}`}
      style={({ pressed }) => [
        styles.badge,
        { width, backgroundColor: theme.card, borderColor: theme.cardBorder },
        pressed && { opacity: 0.8 },
      ]}
    >
      <View
        style={[
          styles.seal,
          item.unlocked ? { backgroundColor: color } : { backgroundColor: "rgba(255,255,255,0.06)", borderColor: "rgba(255,255,255,0.12)", borderWidth: 1 },
        ]}
      >
        <Ionicons name={item.unlocked ? item.icon : "lock-closed"} size={22} color={item.unlocked ? "#FFFFFF" : "rgba(255,255,255,0.35)"} />
      </View>
      <Text style={[styles.badgeTitle, { color: item.unlocked ? theme.text : theme.textSecondary }]} numberOfLines={2}>
        {item.title}
      </Text>
      {item.unlocked ? (
        isNew ? (
          <View style={[styles.pill, { backgroundColor: `${color}1F` }]}>
            <Text style={[styles.pillText, { color }]}>Nova</Text>
          </View>
        ) : (
          <Text style={[styles.badgeMeta, { color: theme.textSecondary }]}>{shortDate(item.unlockedAt) || "Desbloqueada"}</Text>
        )
      ) : (
        <View style={styles.progressWrap}>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${pct * 100}%` }]} />
          </View>
          <Text style={[styles.badgeMeta, { color: theme.textSecondary }]}>
            {item.progress}/{item.target}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

export default function StudentAchievementsScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { theme } = useAppTheme();
  const { session } = useCurrentSession();
  const { primaryColor } = useTrainerBranding();
  const color = primaryColor || theme.primary;
  const [summary, setSummary] = useState<AchievementsSummary | null>(null);
  const [newIds, setNewIds] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState<Achievement | null>(null);
  const today = useMemo(() => new Date(), []);

  const studentId = session?.user.id;
  useFocusEffect(
    useCallback(() => {
      if (!studentId) return;
      let active = true;
      Promise.all([loadAchievementsSummary(studentId), getSeenAchievementIds(studentId)])
        .then(([next, seen]) => {
          if (!active) return;
          const seenSet = new Set(seen);
          const fresh = next.achievements.filter((a) => a.unlocked && !seenSet.has(a.id)).map((a) => a.id);
          setSummary(next);
          setNewIds(new Set(fresh));
          if (fresh.length) void markAchievementsSeen(studentId, fresh).catch(() => undefined);
        })
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }, [studentId]),
  );

  const contentWidth = Math.min(width, MAX_WIDTH) - H_PAD * 2;
  const columns = contentWidth < 300 ? 2 : 3;
  const cellWidth = Math.floor((contentWidth - GRID_GAP * (columns - 1)) / columns);
  const total = summary?.achievements.length ?? 0;
  const unlocked = summary?.unlockedCount ?? 0;
  const weeks = summary?.currentWeeks ?? 0;
  const records = summary?.records.slice(0, 8) ?? [];

  const open = (a: Achievement) => {
    void Haptics.selectionAsync().catch(() => undefined);
    setSelected(a);
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }} showsVerticalScrollIndicator={false}>
        <View style={[styles.hero, { backgroundColor: color, paddingTop: insets.top + 8 }]}>
          <Ionicons name="trophy" size={170} color="rgba(255,255,255,0.12)" style={styles.heroArt} />
          <View style={styles.nav}>
            <TouchableOpacity onPress={() => router.back()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Voltar">
              <Ionicons name="chevron-back" size={26} color="#FFFFFF" />
            </TouchableOpacity>
            <Text style={styles.navTitle}>Conquistas</Text>
            <View style={{ width: 26 }} />
          </View>
          <View style={styles.heroRow}>
            <Text style={styles.heroNumber}>{unlocked}</Text>
            <Text style={styles.heroOf}>de {total}</Text>
          </View>
          <Text style={styles.heroLabel}>conquistas desbloqueadas</Text>
          <View style={styles.heroTrack}>
            <View style={[styles.heroFill, { width: `${total ? (unlocked / total) * 100 : 0}%` }]} />
          </View>
          <View style={styles.heroPills}>
            <View style={styles.heroPill}>
              <Ionicons name="flame" size={14} color="#FFFFFF" />
              <Text style={styles.heroPillText}>
                {weeks} {weeks === 1 ? "semana seguida" : "semanas seguidas"}
              </Text>
            </View>
            <View style={styles.heroPill}>
              <Ionicons name="barbell" size={14} color="#FFFFFF" />
              <Text style={styles.heroPillText}>{summary?.totalWorkouts ?? 0} treinos</Text>
            </View>
          </View>
        </View>

        <View style={[styles.body, { maxWidth: MAX_WIDTH }]}>
          <HomeReveal index={0}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Recordes pessoais</Text>
            <View style={styles.block}>
              {records.length === 0 ? (
                <View style={styles.emptyRow}>
                  <View style={[styles.icon, { backgroundColor: `${color}1F` }]}>
                    <Ionicons name="barbell" size={18} color={color} />
                  </View>
                  <Text style={styles.emptyText}>Registre a carga das séries no treino para ver seus recordes aqui.</Text>
                </View>
              ) : (
                records.map((r, i) => (
                  <View key={r.exerciseName} style={[styles.recordRow, i > 0 && styles.recordDivider]}>
                    <View style={[styles.icon, { backgroundColor: `${color}1F` }]}>
                      <Ionicons name={i === 0 ? "trophy" : "medal"} size={18} color={color} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.recordName} numberOfLines={1}>
                        {r.exerciseName}
                      </Text>
                      <Text style={styles.recordDate}>{shortDate(r.date)}</Text>
                    </View>
                    {isRecentRecord(r, today) ? (
                      <View style={[styles.pill, { backgroundColor: `${color}1F` }]}>
                        <Text style={[styles.pillText, { color }]}>Novo</Text>
                      </View>
                    ) : null}
                    <Text style={styles.recordLoad}>{formatLoad(r.load, r.unit)}</Text>
                  </View>
                ))
              )}
            </View>
          </HomeReveal>

          <HomeReveal index={1}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Conquistas</Text>
            <View style={styles.grid}>
              {summary?.achievements.map((a) => (
                <Badge key={a.id} item={a} width={cellWidth} color={color} isNew={newIds.has(a.id)} onPress={open} theme={theme} />
              ))}
            </View>
          </HomeReveal>
        </View>
      </ScrollView>

      <Modal visible={!!selected} transparent animationType="fade" onRequestClose={() => setSelected(null)}>
        <Pressable style={styles.backdrop} onPress={() => setSelected(null)} accessibilityLabel="Fechar">
          {selected ? (
            <Pressable style={[styles.sheet, { backgroundColor: theme.card, borderColor: theme.cardBorder }]} onPress={() => undefined}>
              <View style={[styles.sealLarge, selected.unlocked ? { backgroundColor: color } : { backgroundColor: "rgba(255,255,255,0.06)" }]}>
                <Ionicons name={selected.unlocked ? selected.icon : "lock-closed"} size={34} color={selected.unlocked ? "#FFFFFF" : "rgba(255,255,255,0.4)"} />
              </View>
              <Text style={[styles.sheetTitle, { color: theme.text }]}>{selected.title}</Text>
              <Text style={[styles.sheetDesc, { color: theme.textSecondary }]}>{selected.description}</Text>
              <View style={[styles.track, styles.sheetTrack]}>
                <View style={[styles.fill, { width: `${Math.min(1, selected.progress / selected.target) * 100}%`, backgroundColor: color }]} />
              </View>
              <Text style={[styles.sheetMeta, { color: theme.textSecondary }]}>
                {selected.unlocked
                  ? `Desbloqueada${selected.unlockedAt ? ` em ${shortDate(selected.unlockedAt)}` : ""}`
                  : `${selected.progress} de ${selected.target}`}
              </Text>
              <TouchableOpacity
                onPress={() => setSelected(null)}
                style={[styles.closeBtn, { backgroundColor: color }]}
                accessibilityRole="button"
              >
                <Text style={styles.closeText}>Fechar</Text>
              </TouchableOpacity>
            </Pressable>
          ) : null}
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  hero: { paddingHorizontal: 22, paddingBottom: 26, overflow: "hidden", borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  heroArt: { position: "absolute", right: -24, bottom: -6, transform: [{ rotate: "-14deg" }] },
  nav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 22 },
  navTitle: { color: "#FFFFFF", fontSize: 18, fontWeight: "600" },
  heroRow: { flexDirection: "row", alignItems: "baseline", gap: 8 },
  heroNumber: { color: "#FFFFFF", fontSize: 64, fontWeight: "800", letterSpacing: -2, lineHeight: 70 },
  heroOf: { color: "rgba(255,255,255,0.85)", fontSize: 22, fontWeight: "700" },
  heroLabel: { color: "#FFFFFF", fontSize: 17, marginTop: 2 },
  heroTrack: { height: 6, borderRadius: 999, backgroundColor: "rgba(0,0,0,0.22)", marginTop: 16, overflow: "hidden" },
  heroFill: { height: 6, borderRadius: 999, backgroundColor: "#FFFFFF" },
  heroPills: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 16 },
  heroPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "rgba(0,0,0,0.22)",
  },
  heroPillText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  body: { paddingHorizontal: H_PAD, width: "100%", alignSelf: "center" },
  sectionTitle: { fontSize: 19, fontWeight: "800", marginTop: 26, marginBottom: 12, letterSpacing: -0.2 },
  block: { backgroundColor: "#0E0E0E", borderRadius: 20, borderWidth: 1, borderColor: "rgba(255,255,255,0.08)", paddingHorizontal: 14 },
  icon: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  recordRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 13 },
  recordDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "rgba(255,255,255,0.10)" },
  recordName: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  recordDate: { color: "rgba(255,255,255,0.55)", fontSize: 12, marginTop: 2 },
  recordLoad: { color: "#FFFFFF", fontSize: 16, fontWeight: "800", fontVariant: ["tabular-nums"] },
  emptyRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 16 },
  emptyText: { flex: 1, color: "rgba(255,255,255,0.65)", fontSize: 14, lineHeight: 19 },
  pill: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, alignSelf: "center" },
  pillText: { fontSize: 11, fontWeight: "800", letterSpacing: 0.2 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: GRID_GAP },
  badge: { borderWidth: 1, borderRadius: 18, paddingVertical: 14, paddingHorizontal: 8, alignItems: "center", gap: 8, minHeight: 138 },
  seal: { width: 48, height: 48, borderRadius: 14, alignItems: "center", justifyContent: "center", transform: [{ rotate: "0deg" }] },
  badgeTitle: { fontSize: 12.5, fontWeight: "700", textAlign: "center", lineHeight: 16 },
  badgeMeta: { fontSize: 11, fontWeight: "600", textAlign: "center", fontVariant: ["tabular-nums"] },
  progressWrap: { width: "100%", alignItems: "center", gap: 4, paddingHorizontal: 6 },
  track: { width: "100%", height: 4, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.10)", overflow: "hidden" },
  fill: { height: 4, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.45)" },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "center", padding: 24 },
  sheet: { borderRadius: 22, borderWidth: 1, padding: 22, alignItems: "center", gap: 10, width: "100%", maxWidth: 420, alignSelf: "center" },
  sealLarge: { width: 76, height: 76, borderRadius: 22, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  sheetTitle: { fontSize: 20, fontWeight: "800", textAlign: "center" },
  sheetDesc: { fontSize: 15, lineHeight: 21, textAlign: "center" },
  sheetTrack: { height: 6, marginTop: 6 },
  sheetMeta: { fontSize: 13, fontWeight: "600" },
  closeBtn: { marginTop: 8, borderRadius: 999, paddingVertical: 12, alignSelf: "stretch", alignItems: "center" },
  closeText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
});
