import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import {
  PhysicalAssessment,
  formatAssessmentDate,
  getAssessmentStatusLabel,
  getAssessmentSummary,
  getAssessmentTypeLabel,
  listAssessmentsForStudent,
  listAssessmentsForTrainer,
} from "@/services/assessment-store";
import { useCurrentSession } from "@/hooks/use-current-session";
import { useResponsiveLayout } from "@/constants/responsive";
import { useAppTheme } from "@/hooks/use-app-theme";
import { StandardScreenHeader } from "@/components/StandardScreenHeader";
import { useTrainerBranding } from "@/hooks/use-trainer-branding";
import { HomeReveal } from "@/components/home-motion";
import { AssessmentHero } from "@/components/internal/AssessmentHero";
import { DeltaPill, IconTile, SectionLabel, internalStyles } from "@/components/internal/ui";

type FilterStatus = "all" | "concluida" | "rascunho";

function getStatusTheme(status: PhysicalAssessment["status"], theme: any) {
  switch (status) {
    case "concluida":
      return {
        label: "Concluída",
        color: theme.badgeSuccessText,
        bgColor: theme.badgeSuccess,
        borderColor: "transparent",
      };
    case "em_andamento":
      return {
        label: "Em andamento",
        color: "#00A3FF",
        bgColor: "rgba(0, 163, 255, 0.12)",
        borderColor: "rgba(0, 163, 255, 0.3)",
      };
    case "rascunho":
    default:
      return {
        label: "Rascunho",
        color: theme.badgeNeutralText,
        bgColor: theme.badgeNeutral,
        borderColor: theme.badgeNeutralBorder,
      };
  }
}

export default function StudentAssessmentsScreen() {
  const { session, loadingSession } = useCurrentSession();
  const { theme, isDark } = useAppTheme();
  const layout = useResponsiveLayout();
  const { primaryColor } = useTrainerBranding();
  const accent = primaryColor || theme.primary;
  const [assessments, setAssessments] = useState<PhysicalAssessment[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedFilter, setSelectedFilter] = useState<FilterStatus>("all");

  const loadAssessments = useCallback(async (asRefresh = false) => {
    if (!session) return;
    if (asRefresh) setRefreshing(true);
    else setLoading(true);

    setError("");
    try {
      const isTrainer = session.user.role === "TRAINER";
      const items = isTrainer
        ? await listAssessmentsForTrainer(session.user.id)
        : await listAssessmentsForStudent(session.user.id);
      setAssessments(items);
    } catch {
      setError("Não foi possível carregar as avaliações.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [session]);

  useFocusEffect(
    useCallback(() => {
      loadAssessments();
    }, [loadAssessments])
  );

  const isTrainer = session?.user.role === "TRAINER";

  const totalCount = assessments.length;
  const concludedCount = useMemo(
    () => assessments.filter((a) => a.status === "concluida").length,
    [assessments]
  );
  const draftCount = useMemo(
    () => assessments.filter((a) => a.status !== "concluida").length,
    [assessments]
  );

  const filteredAssessments = useMemo(() => {
    return assessments.filter((item) => {
      const typeLabel = getAssessmentTypeLabel(item.type).toLowerCase();
      const studentName = (item.studentName || "").toLowerCase();
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch = !q || typeLabel.includes(q) || studentName.includes(q);

      if (selectedFilter === "concluida") {
        return matchesSearch && item.status === "concluida";
      }
      if (selectedFilter === "rascunho") {
        return matchesSearch && item.status !== "concluida";
      }
      return matchesSearch;
    });
  }, [assessments, searchQuery, selectedFilter]);

  // Anterior (por data) de cada avaliação, para variação +/−.
  const previousById = useMemo(() => {
    const sorted = [...assessments].sort(
      (a, b) => new Date(b.assessedAt).getTime() - new Date(a.assessedAt).getTime()
    );
    const map = new Map<string, PhysicalAssessment>();
    sorted.forEach((a, idx) => {
      const prev = sorted.slice(idx + 1).find((p) => (isTrainer ? p.studentId === a.studentId : true));
      if (prev) map.set(a.id, prev);
    });
    return { sorted, map };
  }, [assessments, isTrainer]);

  const latest = !isTrainer ? previousById.sorted[0] : undefined;

  const openDetail = (id: string) =>
    router.push({
      pathname: "/assessment-detail" as never,
      params: { id, role: isTrainer ? "trainer" : "student" },
    });

  const renderAssessmentItem = ({ item }: { item: PhysicalAssessment }) => {
    const summary = getAssessmentSummary(item);
    const isCompleted = item.status === "concluida";
    const statusTheme = getStatusTheme(item.status, theme);
    const typeLabel = getAssessmentTypeLabel(item.type);
    const prev = previousById.map.get(item.id);
    const c = item.composition ?? {};
    const pc = prev?.composition ?? {};
    const measures = [
      { label: "Peso", value: c.weightKg, prev: pc.weightKg, unit: "kg" },
      { label: "Gordura", value: c.bodyFatPercent, prev: pc.bodyFatPercent, unit: "%" },
    ];

    return (
      <View style={[internalStyles.card, styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
        <TouchableOpacity style={styles.cardHeaderRow} onPress={() => openDetail(item.id)} activeOpacity={0.75}>
          <IconTile name="clipboard-outline" color={accent} />
          <View style={styles.cardMainContent}>
            <Text style={[styles.cardTitle, { color: theme.text }]} numberOfLines={1}>
              {typeLabel}
            </Text>
            <Text style={[styles.dateText, { color: theme.textMuted }]} numberOfLines={1}>
              {isTrainer && item.studentName ? `${item.studentName} · ` : ""}
              {formatAssessmentDate(item.assessedAt)}
            </Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: statusTheme.bgColor }]}>
            <View style={[styles.statusDot, { backgroundColor: statusTheme.color }]} />
            <Text style={[styles.statusText, { color: statusTheme.color }]}>
              {getAssessmentStatusLabel(item.status)}
            </Text>
          </View>
        </TouchableOpacity>

        <View style={styles.measureGrid}>
          {measures.map((m) => (
            <View key={m.label} style={[styles.measureCell, { backgroundColor: theme.cardSecondary }]}>
              <Text style={[styles.measureCap, { color: theme.textMuted }]}>{m.label.toUpperCase()}</Text>
              <Text style={[styles.measureVal, { color: theme.text }]} numberOfLines={1}>
                {typeof m.value === "number" ? m.value.toLocaleString("pt-BR") : "—"}
                <Text style={[styles.measureUnit, { color: theme.textSecondary }]}> {m.unit}</Text>
              </Text>
              {typeof m.value === "number" && typeof m.prev === "number" ? (
                <DeltaPill value={m.value - m.prev} unit={m.unit} />
              ) : (
                <Text style={[styles.measureHint, { color: theme.textMuted }]}>
                  {typeof m.value === "number" ? "Primeiro registro" : "Pendente"}
                </Text>
              )}
            </View>
          ))}
        </View>

        <View style={styles.progressSection}>
          <View style={styles.progressHeaderRow}>
            <Text style={[styles.progressSectionLabel, { color: theme.textSecondary }]}>Laudo</Text>
            <Text style={[styles.progressPercentText, { color: theme.textMuted }]}>
              {summary.completedSteps}/{summary.totalSteps} etapas · {summary.progressPercent}%
            </Text>
          </View>
          <View style={[styles.progressTrack, { backgroundColor: theme.cardSecondary }]}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${Math.max(summary.progressPercent, 4)}%`,
                  backgroundColor: summary.progressPercent === 100 ? "#22C55E" : accent,
                },
              ]}
            />
          </View>
        </View>

        <View style={styles.metaRow}>
          <View style={styles.metaRailItem}>
            <Ionicons name="images-outline" size={13} color={theme.textMuted} />
            <Text style={[styles.metaRailText, { color: theme.textSecondary }]}>
              {item.photos?.length || 0} {item.photos?.length === 1 ? "foto" : "fotos"}
            </Text>
          </View>
          <View style={styles.metaRailItem}>
            <Ionicons name="calendar-outline" size={13} color={theme.textMuted} />
            <Text style={[styles.metaRailText, { color: theme.textSecondary }]} numberOfLines={1}>
              Retorno {formatAssessmentDate(item.nextAssessmentAt)}
            </Text>
          </View>
        </View>

        <View style={styles.cardActionsRow}>
          <TouchableOpacity
            style={[styles.actionButtonSecondary, { backgroundColor: theme.cardSecondary, borderColor: theme.cardBorder }]}
            onPress={() => openDetail(item.id)}
            activeOpacity={0.75}
          >
            <Ionicons name="eye-outline" size={15} color={theme.text} />
            <Text style={[styles.actionButtonSecondaryText, { color: theme.text }]}>Ver laudo</Text>
          </TouchableOpacity>

          {isTrainer && !isCompleted ? (
            <TouchableOpacity
              style={[styles.actionButtonPrimary, { backgroundColor: accent }]}
              onPress={() =>
                router.push({
                  pathname: "/assessment-editor" as never,
                  params: { id: item.id },
                })
              }
              activeOpacity={0.75}
            >
              <Ionicons name="create-outline" size={15} color="#FFFFFF" />
              <Text style={styles.actionButtonPrimaryText}>Continuar</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    );
  };

  if (loadingSession || (loading && !refreshing)) {
    return (
      <View style={[styles.centerState, { backgroundColor: theme.background }]}>
        <ActivityIndicator color={accent} />
        <Text style={[styles.centerText, { color: theme.textSecondary }]}>Carregando avaliações...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={[styles.centerState, { backgroundColor: theme.background }]}>
        <IconTile name="alert-circle-outline" color="#EF4444" />
        <Text style={[styles.centerTitle, { color: theme.text }]}>Falha ao carregar</Text>
        <Text style={[styles.centerText, { color: theme.textSecondary }]}>{error}</Text>
        <TouchableOpacity style={[styles.retryButton, { backgroundColor: accent }]} onPress={() => loadAssessments()} activeOpacity={0.75}>
          <Text style={styles.retryButtonText}>Tentar novamente</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const filters: { key: FilterStatus; label: string; count: number }[] = [
    { key: "all", label: "Todas", count: totalCount },
    { key: "concluida", label: "Concluídas", count: concludedCount },
    { key: "rascunho", label: "Rascunhos", count: draftCount },
  ];

  const listHeader = (
    <View>
      {latest ? (
        <HomeReveal index={0}>
          <AssessmentHero
            accent={accent}
            latest={latest}
            previous={previousById.map.get(latest.id)}
            onOpen={() => openDetail(latest.id)}
          />
        </HomeReveal>
      ) : null}

      <HomeReveal index={1}>
        <View style={styles.filterRow}>
          {filters.map((f) => {
            const active = selectedFilter === f.key;
            return (
              <TouchableOpacity
                key={f.key}
                style={[
                  styles.filterChip,
                  active
                    ? { backgroundColor: accent, borderColor: accent }
                    : { backgroundColor: theme.card, borderColor: theme.cardBorder },
                ]}
                onPress={() => setSelectedFilter(f.key)}
                activeOpacity={0.75}
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.filterChipText, { color: active ? "#FFFFFF" : theme.textSecondary }]}>
                  {f.label} · {f.count}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {totalCount > 2 ? (
          <View style={[styles.searchContainer, { backgroundColor: theme.inputBackground, borderColor: theme.inputBorder }]}>
            <Ionicons name="search" size={16} color={theme.textMuted} />
            <TextInput
              style={[styles.searchInput, { color: theme.text }]}
              placeholder={isTrainer ? "Buscar por aluno ou tipo..." : "Buscar avaliação..."}
              placeholderTextColor={theme.placeholder}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {searchQuery ? (
              <TouchableOpacity onPress={() => setSearchQuery("")} hitSlop={8} accessibilityLabel="Limpar busca">
                <Ionicons name="close-circle" size={16} color={theme.textMuted} />
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}

        {filteredAssessments.length > 0 ? (
          <SectionLabel
            title="Histórico"
            meta={`${filteredAssessments.length} ${filteredAssessments.length === 1 ? "avaliação" : "avaliações"}`}
            theme={theme}
          />
        ) : null}
      </HomeReveal>
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StandardScreenHeader
        title={isTrainer ? "Avaliações dos Alunos" : "Minhas Avaliações"}
        subtitle={isTrainer ? "Relatórios físicos e funcionais" : "Relatórios liberados pelo personal"}
        onBack={() => router.back()}
        actions={
          isTrainer
            ? [
                {
                  icon: "add",
                  onPress: () => router.push("/assessment-editor" as never),
                  isPrimary: true,
                  accessibilityLabel: "Nova Avaliação",
                },
              ]
            : []
        }
      />

      <FlatList
        data={filteredAssessments}
        keyExtractor={(item) => item.id}
        renderItem={renderAssessmentItem}
        ListHeaderComponent={listHeader}
        contentContainerStyle={[styles.listContent, { paddingHorizontal: layout.horizontalPadding }]}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => loadAssessments(true)} tintColor={accent} />
        }
        ListEmptyComponent={
          <View style={[internalStyles.card, styles.emptyCard, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
            <IconTile name="clipboard-outline" color={accent} size={18} />
            <Text style={[styles.emptyTitle, { color: theme.text }]}>
              {searchQuery || selectedFilter !== "all"
                ? "Nenhuma avaliação encontrada"
                : "Nenhuma avaliação cadastrada"}
            </Text>
            <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
              {searchQuery || selectedFilter !== "all"
                ? "Tente ajustar os filtros ou termo de busca."
                : isTrainer
                ? "Toque no botão + acima para cadastrar a primeira avaliação física."
                : "Quando seu personal cadastrar seu laudo, ele aparecerá aqui."}
            </Text>
            {isTrainer && !searchQuery && selectedFilter === "all" ? (
              <TouchableOpacity
                style={[styles.emptyCreateBtn, { backgroundColor: accent }]}
                onPress={() => router.push("/assessment-editor" as never)}
                activeOpacity={0.75}
              >
                <Ionicons name="add" size={16} color="#FFFFFF" />
                <Text style={styles.emptyCreateBtnText}>Criar nova avaliação</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        }
        ListFooterComponent={<View style={{ height: 40 }} />}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  listContent: { paddingTop: 12 },
  filterRow: { flexDirection: "row", gap: 8, marginTop: 16, marginBottom: 12, flexWrap: "wrap" },
  filterChip: { paddingHorizontal: 14, height: 34, justifyContent: "center", borderRadius: 999, borderWidth: 1 },
  filterChipText: { fontSize: 12, fontWeight: "700" },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 8,
    paddingHorizontal: 12,
    height: 44,
  },
  searchInput: { flex: 1, fontSize: 14, paddingVertical: 0 },
  card: { gap: 14 },
  cardHeaderRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  cardMainContent: { flex: 1, minWidth: 0 },
  cardTitle: { fontSize: 15, fontWeight: "800" },
  dateText: { fontSize: 12, fontWeight: "600", marginTop: 2 },
  statusBadge: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontSize: 11, fontWeight: "800" },
  measureGrid: { flexDirection: "row", justifyContent: "space-between" },
  measureCell: { width: "48.5%", height: 92, borderRadius: 14, padding: 12, justifyContent: "space-between", alignItems: "flex-start" },
  measureCap: { fontSize: 10, fontWeight: "700", letterSpacing: 0.8 },
  measureVal: { fontSize: 20, fontWeight: "800" },
  measureUnit: { fontSize: 12, fontWeight: "700" },
  measureHint: { fontSize: 11, fontWeight: "600" },
  progressSection: { gap: 8 },
  progressHeaderRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  progressSectionLabel: { fontSize: 12, fontWeight: "700" },
  progressPercentText: { fontSize: 12, fontWeight: "600" },
  progressTrack: { height: 6, borderRadius: 999, overflow: "hidden" },
  progressFill: { height: 6, borderRadius: 999 },
  metaRow: { flexDirection: "row", gap: 16, flexWrap: "wrap" },
  metaRailItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  metaRailText: { fontSize: 12, fontWeight: "600" },
  cardActionsRow: { flexDirection: "row", gap: 8 },
  actionButtonSecondary: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
  },
  actionButtonSecondaryText: { fontSize: 13, fontWeight: "800" },
  actionButtonPrimary: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 44,
    borderRadius: 12,
  },
  actionButtonPrimaryText: { color: "#FFFFFF", fontSize: 13, fontWeight: "800" },
  emptyCard: { alignItems: "center", gap: 10, paddingVertical: 32, marginTop: 4 },
  emptyTitle: { fontSize: 16, fontWeight: "800", textAlign: "center", marginTop: 4 },
  emptyText: { fontSize: 13, lineHeight: 19, textAlign: "center", maxWidth: 280 },
  emptyCreateBtn: { flexDirection: "row", alignItems: "center", gap: 6, height: 44, paddingHorizontal: 18, borderRadius: 12, marginTop: 6 },
  emptyCreateBtnText: { color: "#FFFFFF", fontSize: 13, fontWeight: "800" },
  centerState: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10, padding: 24 },
  centerTitle: { fontSize: 17, fontWeight: "800" },
  centerText: { fontSize: 13, textAlign: "center" },
  retryButton: { height: 44, paddingHorizontal: 20, borderRadius: 12, justifyContent: "center", marginTop: 6 },
  retryButtonText: { color: "#FFFFFF", fontSize: 13, fontWeight: "800" },
});
