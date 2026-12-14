import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Alert, Linking, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";

import { StandardScreenHeader } from "@/components/StandardScreenHeader";
import { Enter } from "@/components/ui/enter";
import { PressableScale } from "@/components/ui/pressable-scale";
import { radius, space, type } from "@/constants/design";
import { useResponsiveLayout } from "@/constants/responsive";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useCurrentSession } from "@/hooks/use-current-session";
import { getWhatsAppUrl } from "@/services/student-profile-store";
import {
  TRAINER_TODAY_LABELS,
  type TrainerTodayItem,
  type TrainerTodayPanel,
  type TrainerTodayReason,
  loadTrainerTodayPanel,
} from "@/services/trainer-today-service";

const SECTION_ORDER: TrainerTodayReason[] = ["pain", "missing", "expiring", "trained"];

const SECTION_META: Record<TrainerTodayReason, { icon: keyof typeof Ionicons.glyphMap; empty: string }> = {
  pain: { icon: "bandage-outline", empty: "Ninguém relatou dor nos últimos 7 dias." },
  missing: { icon: "time-outline", empty: "Todos os alunos ativos treinaram nos últimos 5 dias." },
  expiring: { icon: "calendar-outline", empty: "Nenhum treino vence nos próximos 7 dias." },
  trained: { icon: "checkmark-circle-outline", empty: "Ninguém registrou treino hoje ainda." },
};

export default function TrainerTodayScreen() {
  const router = useRouter();
  const layout = useResponsiveLayout();
  const { theme } = useAppTheme();
  const { session } = useCurrentSession();
  const [panel, setPanel] = useState<TrainerTodayPanel | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const trainerId = session?.user.id;

  const load = useCallback(
    async (asRefresh = false) => {
      if (!trainerId) return;
      if (asRefresh) setRefreshing(true);
      setError("");
      try {
        setPanel(await loadTrainerTodayPanel(trainerId));
      } catch {
        setError("Não foi possível carregar o painel do dia.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [trainerId],
  );

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const colorFor = (reason: TrainerTodayReason) =>
    reason === "pain"
      ? theme.semantic.danger
      : reason === "missing"
        ? theme.semantic.warning
        : reason === "expiring"
          ? theme.semantic.info
          : theme.semantic.success;

  const openWhatsApp = async (item: TrainerTodayItem) => {
    const url = getWhatsAppUrl(item.phone, item.whatsappMessage);
    if (!url) {
      Alert.alert("WhatsApp indisponível", `Cadastre o telefone de ${item.firstName} para enviar a mensagem.`);
      return;
    }
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert("Não foi possível abrir", "Verifique se o WhatsApp está instalado.");
    }
  };

  const openStudent = (studentId: string) => {
    router.push({ pathname: "/profile" as never, params: { studentId } });
  };

  const totalAttention = panel ? panel.counts.pain + panel.counts.missing + panel.counts.expiring : 0;

  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      <StandardScreenHeader
        title="Painel do dia"
        subtitle={panel ? (totalAttention ? `${totalAttention} alunos pedem atenção` : "Tudo em ordem hoje") : undefined}
        actions={[
          {
            icon: "copy-outline",
            accessibilityLabel: "Modelos de semana",
            onPress: () => router.push("/trainer-week-templates" as never),
          },
        ]}
      />
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={theme.primary} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: layout.horizontalPadding,
            paddingBottom: layout.stackBottomPadding,
            paddingTop: space.md,
            width: "100%",
            maxWidth: layout.contentMaxWidth,
            alignSelf: "center",
            gap: space.lg,
          }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={theme.primary} />}
        >
          {error ? (
            <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
              <Text style={[styles.body, { color: theme.semantic.danger }]}>{error}</Text>
            </View>
          ) : null}

          {panel ? (
            <Enter index={0}>
              <View style={styles.counters}>
                {SECTION_ORDER.map((reason) => (
                  <View
                    key={reason}
                    style={[styles.counter, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
                    accessibilityLabel={`${TRAINER_TODAY_LABELS[reason]}: ${panel.counts[reason]}`}
                  >
                    <Text style={[styles.counterValue, { color: colorFor(reason) }]}>{panel.counts[reason]}</Text>
                    <Text style={[styles.caption, styles.counterCaption, { color: theme.textSecondary }]} numberOfLines={2}>
                      {TRAINER_TODAY_LABELS[reason]}
                    </Text>
                  </View>
                ))}
              </View>
            </Enter>
          ) : null}

          {panel && panel.totalStudents === 0 ? (
            <Enter index={1}>
              <View style={[styles.card, styles.emptyBig, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
                <Ionicons name="people-outline" size={32} color={theme.primary} />
                <Text style={[styles.title, { color: theme.text }]}>Nenhum aluno ainda</Text>
                <Text style={[styles.body, { color: theme.textSecondary, textAlign: "center" }]}>
                  Quando você cadastrar alunos, o painel mostra aqui quem treinou, quem sumiu e quem precisa de atenção.
                </Text>
              </View>
            </Enter>
          ) : null}

          {panel && panel.totalStudents > 0
            ? SECTION_ORDER.map((reason, sectionIndex) => {
                const items = panel.sections[reason];
                const color = colorFor(reason);
                return (
                  <Enter key={reason} index={sectionIndex + 1}>
                    <View style={styles.sectionHeader}>
                      <Ionicons name={SECTION_META[reason].icon} size={18} color={color} />
                      <Text style={[styles.title, { color: theme.text }]}>{TRAINER_TODAY_LABELS[reason]}</Text>
                      <Text style={[styles.caption, { color: theme.textMuted }]}>{items.length}</Text>
                    </View>
                    {items.length === 0 ? (
                      <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
                        <Text style={[styles.body, { color: theme.textSecondary }]}>{SECTION_META[reason].empty}</Text>
                      </View>
                    ) : (
                      <View style={{ gap: space.sm }}>
                        {items.map((item) => (
                          <PressableScale
                            key={`${reason}-${item.studentId}`}
                            onPress={() => openStudent(item.studentId)}
                            accessibilityRole="button"
                            accessibilityLabel={`Abrir ${item.name}. ${item.detail}`}
                            style={[styles.card, styles.row, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
                          >
                            <View style={[styles.dot, { backgroundColor: color }]} />
                            <View style={styles.rowText}>
                              <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>
                                {item.name}
                              </Text>
                              <Text style={[styles.caption, { color: theme.textSecondary }]} numberOfLines={1}>
                                {item.detail}
                              </Text>
                            </View>
                            <PressableScale
                              onPress={() => openWhatsApp(item)}
                              accessibilityRole="button"
                              accessibilityLabel={`Enviar mensagem no WhatsApp para ${item.firstName}`}
                              hitSlop={8}
                              style={[styles.waButton, { backgroundColor: theme.primarySoft, borderColor: theme.primaryBorder }]}
                            >
                              <Ionicons name="logo-whatsapp" size={18} color={theme.primary} />
                            </PressableScale>
                          </PressableScale>
                        ))}
                      </View>
                    )}
                  </Enter>
                );
              })
            : null}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  counterCaption: { fontSize: 11, lineHeight: 14, textAlign: "center" },
  screen: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  counters: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  counter: {
    flexGrow: 1,
    flexBasis: "22%",
    minWidth: 72,
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingVertical: space.md,
    paddingHorizontal: space.sm,
    alignItems: "center",
    gap: space.xs,
  },
  counterValue: { ...type.heading },
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: space.sm, marginBottom: space.sm },
  card: { borderWidth: 1, borderRadius: radius.lg, padding: space.md },
  emptyBig: { alignItems: "center", gap: space.sm, paddingVertical: space.xl },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  rowText: { flex: 1, gap: 2 },
  dot: { width: 8, height: 8, borderRadius: radius.pill },
  waButton: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { ...type.title },
  name: { ...type.body, fontWeight: "700" },
  body: { ...type.body },
  caption: { ...type.caption },
});
