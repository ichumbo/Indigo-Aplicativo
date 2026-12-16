import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useMemo } from "react";
import { Pressable, ScrollView, StatusBar, StyleSheet, Switch, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { onboarding, useOnboarding } from "@/components/onboarding/onboarding-store";
import { StandardScreenHeader } from "@/components/StandardScreenHeader";
import { useResponsiveLayout } from "@/constants/responsive";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useCurrentSession } from "@/hooks/use-current-session";
import { summarize, type TourSummaryItem } from "@/onboarding-engine";
import { getHomeRouteForRole, getRolePermissions } from "@/services/auth-store";

const STATUS_LABEL: Record<string, string> = {
  not_started: "Novo",
  in_progress: "Em andamento",
  paused: "Pausado",
  completed: "Concluído",
  skipped: "Pulado",
};

/** Central de tutoriais: refazer o inicial, aprender um módulo, continuar, concluídos e novidades. */
export default function OnboardingHelpScreen() {
  const router = useRouter();
  const { theme } = useAppTheme();
  const layout = useResponsiveLayout();
  const { session } = useCurrentSession();
  const snap = useOnboarding();
  const accent = theme.primary;

  useEffect(() => {
    if (session && (!snap.ready || snap.user?.id !== session.user.id)) {
      void onboarding.load({ id: session.user.id, role: session.user.role, permissions: getRolePermissions(session.user.role) });
    }
  }, [session, snap.ready, snap.user?.id]);

  // Ao sair da central, a versão atual do app conta como "vista" (novidades zeram).
  useEffect(() => () => onboarding.markAppVersionSeen(), []);

  const summary = useMemo(() => (snap.state ? summarize(snap.tours, snap.state) : null), [snap.state, snap.tours]);

  const open = (item: TourSummaryItem, restart: boolean) => {
    if (!session) return;
    onboarding.requestStart(item.tour.id, { restart });
    const route = item.tour.route ?? getHomeRouteForRole(session.user.role);
    router.replace(route as never);
  };

  const modules = summary?.items.filter((i) => !i.tour.isIntro) ?? [];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]} edges={["left", "right", "bottom"]}>
      <StatusBar barStyle="light-content" />
      <StandardScreenHeader title="Tutoriais" subtitle="Aprenda no seu ritmo" onBack={() => router.back()} />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: layout.horizontalPadding, maxWidth: layout.contentMaxWidth },
        ]}
      >
        {summary?.intro ? (
          <Pressable
            onPress={() => open(summary.intro!, true)}
            accessibilityRole="button"
            accessibilityLabel="Refazer o tutorial inicial"
            style={[styles.hero, { borderColor: accent }]}
          >
            <View style={[styles.heroIcon, { backgroundColor: accent }]}>
              <Ionicons name="play" size={18} color="#FFFFFF" />
            </View>
            <View style={styles.flex}>
              <Text style={styles.heroTitle}>Refazer tutorial inicial</Text>
              <Text style={styles.heroHint}>Um passeio rápido pela navegação do app</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.6)" />
          </Pressable>
        ) : null}

        {summary?.interrupted.length ? (
          <Section title="Continuar de onde parou">
            {summary.interrupted.map((item) => (
              <Row
                key={item.tour.id}
                item={item}
                accent={accent}
                label={`Passo ${item.progress.stepIndex + 1} de ${item.tour.steps.length}`}
                onPress={() => open(item, false)}
              />
            ))}
          </Section>
        ) : null}

        {summary?.whatsNew.length ? (
          <Section title="Novidades">
            {summary.whatsNew.map((item) => (
              <Row key={item.tour.id} item={item} accent={accent} label="Novo" onPress={() => open(item, true)} />
            ))}
          </Section>
        ) : null}

        <Section title="Aprender um módulo">
          {modules.map((item) => (
            <Row
              key={item.tour.id}
              item={item}
              accent={accent}
              label={STATUS_LABEL[item.progress.status]}
              onPress={() => open(item, item.progress.status !== "in_progress" && item.progress.status !== "paused")}
            />
          ))}
        </Section>

        <View style={styles.settings}>
          <View style={styles.settingRow}>
            <View style={styles.flex}>
              <Text style={[styles.settingTitle, { color: theme.text }]}>Abrir tutoriais automaticamente</Text>
              <Text style={[styles.settingHint, { color: theme.textMuted }]}>No primeiro acesso a cada tela</Text>
            </View>
            <Switch
              value={!snap.state?.autoStartDisabled}
              onValueChange={(on) => onboarding.setAutoStartDisabled(!on)}
              trackColor={{ true: accent, false: "rgba(255,255,255,0.2)" }}
              accessibilityLabel="Abrir tutoriais automaticamente"
            />
          </View>
          <Pressable
            onPress={() => onboarding.reset()}
            accessibilityRole="button"
            accessibilityLabel="Reiniciar todos os tutoriais"
            style={styles.resetBtn}
          >
            <Ionicons name="refresh" size={16} color={accent} />
            <Text style={[styles.resetText, { color: accent }]}>Reiniciar todos os tutoriais</Text>
          </Pressable>
          {summary ? (
            <Text style={[styles.meta, { color: theme.textMuted }]}>
              {summary.completed.length} de {summary.items.length} concluídos
            </Text>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const { theme } = useAppTheme();
  return (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, { color: theme.textMuted }]} accessibilityRole="header">
        {title.toUpperCase()}
      </Text>
      <View style={styles.group}>{children}</View>
    </View>
  );
}

function Row({ item, label, accent, onPress }: { item: TourSummaryItem; label: string; accent: string; onPress: () => void }) {
  const done = item.progress.status === "completed";
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${item.tour.title}. ${label}`}
      accessibilityHint="Abre a tela e inicia o tutorial"
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      <View style={styles.flex}>
        <Text style={styles.rowTitle}>{item.tour.title}</Text>
        <Text style={styles.rowHint} numberOfLines={1}>
          {item.tour.description}
        </Text>
      </View>
      <View style={[styles.chip, done ? styles.chipDone : { borderColor: accent }]}>
        {done ? <Ionicons name="checkmark" size={12} color="#FFFFFF" /> : null}
        <Text style={[styles.chipText, !done && { color: accent }]}>{label}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { paddingTop: 8, paddingBottom: 48, width: "100%", alignSelf: "center" },
  flex: { flex: 1 },
  hero: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: "#0E0E10",
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
  },
  heroIcon: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  heroTitle: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
  heroHint: { color: "rgba(255,255,255,0.6)", fontSize: 13, marginTop: 2 },
  section: { marginTop: 24 },
  sectionTitle: { color: "rgba(255,255,255,0.5)", fontSize: 11, fontWeight: "800", letterSpacing: 1.4, marginBottom: 8 },
  group: {
    backgroundColor: "#0E0E10",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(255,255,255,0.08)",
  },
  rowPressed: { backgroundColor: "rgba(255,255,255,0.04)" },
  rowTitle: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  rowHint: { color: "rgba(255,255,255,0.55)", fontSize: 13, marginTop: 2 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  chipDone: { backgroundColor: "rgba(255,255,255,0.1)", borderColor: "transparent" },
  chipText: { color: "#FFFFFF", fontSize: 11, fontWeight: "800" },
  settings: { marginTop: 28, gap: 16 },
  settingRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  settingTitle: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  settingHint: { color: "rgba(255,255,255,0.55)", fontSize: 13, marginTop: 2 },
  resetBtn: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6 },
  resetText: { fontSize: 14, fontWeight: "800" },
  meta: { color: "rgba(255,255,255,0.45)", fontSize: 12 },
});
