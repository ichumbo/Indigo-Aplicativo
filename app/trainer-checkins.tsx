import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StandardScreenHeader } from "@/components/StandardScreenHeader";
import { HomeReveal } from "@/components/home-motion";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useCurrentSession } from "@/hooks/use-current-session";
import { useTrainerBranding } from "@/hooks/use-trainer-branding";
import {
  type CheckinComparison,
  type Trend,
  type TrendMetric,
  getStudentCheckinSummary,
  weekRangeLabel,
} from "@/services/checkin-store";
import { listStudentProfilesForTrainer } from "@/services/student-profile-store";

const ALERT = "#E0A100";
type Row = { id: string; name: string; summary: CheckinComparison | null };

const METRICS: { key: TrendMetric; label: string; worseWhen: "up" | "down" }[] = [
  { key: "sleep", label: "Sono", worseWhen: "down" },
  { key: "energy", label: "Energia", worseWhen: "down" },
  { key: "stress", label: "Estresse", worseWhen: "up" },
  { key: "diet", label: "Dieta", worseWhen: "down" },
  { key: "training", label: "Treino", worseWhen: "down" },
];

const arrow = (t: Trend) => (t === "up" ? "arrow-up" : t === "down" ? "arrow-down" : t === "same" ? "remove" : null);

export default function TrainerCheckinsScreen() {
  const insets = useSafeAreaInsets();
  const { theme, isDark } = useAppTheme();
  const { primaryColor } = useTrainerBranding();
  const { session } = useCurrentSession();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const block = isDark ? "#0E0E0E" : theme.cardSecondary;

  const load = useCallback(async () => {
    if (!session || session.user.role !== "TRAINER") return;
    try {
      const profiles = await listStudentProfilesForTrainer(session.user.id, session.user.id, "trainer");
      const next = await Promise.all(
        profiles.map(async (p) => ({ id: p.id, name: p.registration.fullName, summary: await getStudentCheckinSummary(p.id) }))
      );
      next.sort((a, b) => (b.summary?.alerts.length ?? -1) - (a.summary?.alerts.length ?? -1) || a.name.localeCompare(b.name));
      setRows(next);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [session]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const withAlert = rows.filter((r) => r.summary?.alerts.length).length;
  const answered = rows.filter((r) => r.summary).length;

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StandardScreenHeader
        title="Check-ins semanais"
        subtitle={rows.length ? `${answered} de ${rows.length} responderam · ${withAlert} com alerta` : "Como seus alunos estão"}
        onBack={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)" as never))}
        brandColor={primaryColor}
      />
      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={primaryColor} />
      ) : (
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 40 }]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={primaryColor} />}
        >
          {rows.length === 0 ? (
            <Text style={[styles.empty, { color: theme.textSecondary }]}>Nenhum aluno vinculado ainda.</Text>
          ) : null}
          {rows.map((row, i) => {
            const s = row.summary;
            const hasAlert = Boolean(s?.alerts.length);
            return (
              <HomeReveal key={row.id} index={Math.min(i, 6)}>
                <TouchableOpacity
                  activeOpacity={0.75}
                  onPress={() => router.push(`/trainer-student-report?studentId=${encodeURIComponent(row.id)}` as never)}
                  accessibilityRole="button"
                  accessibilityLabel={`${row.name}${hasAlert ? ", com alerta" : ""}. Abrir relatório`}
                  style={[styles.card, { backgroundColor: theme.card, borderColor: hasAlert ? `${ALERT}80` : theme.cardBorder }]}
                >
                  <View style={styles.head}>
                    <View style={[styles.avatar, { backgroundColor: `${primaryColor}1F` }]}>
                      <Text style={[styles.avatarText, { color: primaryColor }]}>{row.name.trim().charAt(0).toUpperCase()}</Text>
                    </View>
                    <View style={styles.headBody}>
                      <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>{row.name}</Text>
                      <Text style={[styles.meta, { color: theme.textSecondary }]} numberOfLines={1}>
                        {s ? `Semana ${weekRangeLabel(s.latest.weekKey)}${s.previous ? "" : " · sem semana anterior"}` : "Ainda sem check-in"}
                      </Text>
                    </View>
                    {hasAlert ? (
                      <View style={[styles.badge, { backgroundColor: `${ALERT}1F` }]}>
                        <Ionicons name="warning-outline" size={13} color={ALERT} />
                        <Text style={[styles.badgeText, { color: ALERT }]}>{s!.alerts.length}</Text>
                      </View>
                    ) : null}
                    <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
                  </View>

                  {s ? (
                    <View style={[styles.metrics, { backgroundColor: block, borderColor: theme.cardBorder }]}>
                      {METRICS.map((m) => {
                        const t = s.trends[m.key];
                        const icon = arrow(t);
                        const worse = t === m.worseWhen;
                        return (
                          <View key={m.key} style={styles.metric}>
                            <Text style={[styles.metricLabel, { color: theme.textSecondary }]} numberOfLines={1}>{m.label}</Text>
                            <View style={styles.metricValueRow}>
                              <Text style={[styles.metricValue, { color: theme.text }]}>{s.latest[m.key as "sleep"]}</Text>
                              {icon ? <Ionicons name={icon} size={12} color={worse ? ALERT : theme.textSecondary} /> : null}
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  ) : null}

                  {s?.latest.pain?.has && !hasAlert ? (
                    <Text style={[styles.note, { color: theme.textSecondary }]} numberOfLines={1}>
                      Dor: {s.latest.pain.location || "sem local"} {s.latest.pain.intensity ?? 0}/10
                    </Text>
                  ) : null}
                  {hasAlert ? (
                    <View style={styles.alerts}>
                      {s!.alerts.map((a) => (
                        <View key={a.metric} style={styles.alertRow}>
                          <View style={[styles.dot, { backgroundColor: ALERT }]} />
                          <Text style={[styles.alertText, { color: theme.text }]} numberOfLines={2}>{a.message}</Text>
                        </View>
                      ))}
                    </View>
                  ) : null}
                  {s?.latest.comment ? (
                    <Text style={[styles.note, { color: theme.textSecondary }]} numberOfLines={2}>“{s.latest.comment}”</Text>
                  ) : null}
                </TouchableOpacity>
              </HomeReveal>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, gap: 12, width: "100%", maxWidth: 720, alignSelf: "center" },
  empty: { textAlign: "center", marginTop: 40, fontSize: 14 },
  card: { borderWidth: 1, borderRadius: 20, padding: 14, gap: 10 },
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  avatar: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  avatarText: { fontSize: 14, fontWeight: "800" },
  headBody: { flex: 1, minWidth: 0 },
  name: { fontSize: 15, fontWeight: "800" },
  meta: { fontSize: 12, marginTop: 1 },
  badge: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
  badgeText: { fontSize: 12, fontWeight: "800" },
  metrics: { flexDirection: "row", borderWidth: 1, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 6 },
  metric: { flex: 1, alignItems: "center", minWidth: 0 },
  metricLabel: { fontSize: 10.5, fontWeight: "700" },
  metricValueRow: { flexDirection: "row", alignItems: "center", gap: 2, marginTop: 3 },
  metricValue: { fontSize: 16, fontWeight: "800" },
  alerts: { gap: 6 },
  alertRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  alertText: { flex: 1, fontSize: 13, fontWeight: "600" },
  note: { fontSize: 12.5, fontStyle: "italic" },
});
