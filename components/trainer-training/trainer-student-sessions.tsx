import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { HomeReveal } from "@/components/home-motion";
import { UserAvatar } from "@/components/user-avatar";
import type { StudentProfile } from "@/services/student-profile-store";
import {
  formatTrainingDate,
  getActiveVersion,
  getSessionEffectiveStatus,
  type TrainingPlan,
  type TrainingSession,
  type TrainingSessionStatus,
  type TrainingSessionsPage,
} from "@/services/training-plan-store";

import { AppTheme, IconTile, SectionLabel, TrainerTrainingHeader } from "./shared";

const STATUS: Record<TrainingSessionStatus, { label: string; color: string; icon: keyof typeof Ionicons.glyphMap }> = {
  liberado: { label: "Liberado", color: "#22C55E", icon: "lock-open-outline" },
  programado: { label: "Programado", color: "#F59E0B", icon: "time-outline" },
  bloqueado: { label: "Bloqueado", color: "#EF4444", icon: "lock-closed-outline" },
  vencido: { label: "Vencido", color: "#EF4444", icon: "alert-circle-outline" },
  pausado: { label: "Pausado", color: "#A1A1AA", icon: "pause-circle-outline" },
  rascunho: { label: "Rascunho", color: "#A1A1AA", icon: "document-text-outline" },
  substituido: { label: "Substituído", color: "#71717A", icon: "archive-outline" },
  arquivado: { label: "Arquivado", color: "#71717A", icon: "archive-outline" },
};

function isPast(value: string) {
  return new Date(value).getTime() < new Date().getTime();
}

/** Ação de 1 toque conforme o status: rascunho publica, bloqueado/pausado libera, liberado bloqueia. */
function getReleaseAction(status: TrainingSessionStatus) {
  if (status === "rascunho") return { label: "Enviar", icon: "paper-plane-outline" as const };
  if (status === "bloqueado" || status === "pausado") return { label: "Liberar", icon: "lock-open-outline" as const };
  if (status === "liberado" || status === "programado") return { label: "Bloquear", icon: "lock-closed-outline" as const };
  return null;
}

type Props = {
  theme: AppTheme;
  brandColor: string;
  topInset: number;
  horizontalPadding: number;
  bottomPadding: number;
  student?: StudentProfile;
  studentName: string;
  plan?: TrainingPlan;
  pageData: TrainingSessionsPage | null;
  loading: boolean;
  busySessionId: string | null;
  onRefresh: () => void;
  onPrevPage: () => void;
  onNextPage: () => void;
  onBack: () => void;
  onCreateNew: () => void;
  onOpenSession: (id: string) => void;
  onDuplicateSession: (id: string) => void;
  onDeleteSession: (id: string, name: string) => void;
  onToggleRelease: (session: TrainingSession) => void;
  onOpenTemplates: () => void;
  onOpenMyExercises: () => void;
};

/** Visão do personal com aluno escolhido: plano, sessões com cadeado e ações rápidas. */
export function TrainerStudentSessions({
  theme,
  brandColor,
  topInset,
  horizontalPadding,
  bottomPadding,
  student,
  studentName,
  plan,
  pageData,
  loading,
  busySessionId,
  onRefresh,
  onPrevPage,
  onNextPage,
  onBack,
  onCreateNew,
  onOpenSession,
  onDuplicateSession,
  onDeleteSession,
  onToggleRelease,
  onOpenTemplates,
  onOpenMyExercises,
}: Props) {
  const [query, setQuery] = useState("");
  const items = useMemo(() => pageData?.items ?? [], [pageData?.items]);
  const firstName = studentName.split(" ")[0];

  const { releasedCount, filtered } = useMemo(() => {
    const q = query.trim().toLowerCase();
    let released = 0;
    const list: TrainingSession[] = [];
    for (const item of items) {
      if (getSessionEffectiveStatus(item) === "liberado") released += 1;
      const v = getActiveVersion(item);
      if (!q || v.name?.toLowerCase().includes(q) || v.identifier?.toLowerCase().includes(q)) list.push(item);
    }
    return { releasedCount: released, filtered: list };
  }, [items, query]);

  const total = items.length;
  const releasedPercent = total > 0 ? Math.round((releasedCount / total) * 100) : 0;
  const planExpired = plan?.validUntil ? isPast(plan.validUntil) : false;

  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      <StatusBar barStyle="light-content" />
      <TrainerTrainingHeader
        title={`Treinos de ${firstName}`}
        subtitle={student?.registration?.mainGoal || undefined}
        topInset={topInset}
        horizontalPadding={horizontalPadding}
        brandColor={brandColor}
        theme={theme}
        onBack={onBack}
        onAdd={onCreateNew}
        addLabel="Novo treino"
      />

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: horizontalPadding, paddingBottom: bottomPadding, paddingTop: 4 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={loading && !!pageData} onRefresh={onRefresh} tintColor={brandColor} />}
      >
        {/* Plano do aluno */}
        <HomeReveal index={0}>
          <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
            <View style={styles.planTop}>
              <UserAvatar uri={student?.registration?.avatar} name={studentName} size={44} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.eyebrow}>PLANO ATUAL</Text>
                <Text style={[styles.planName, { color: theme.text }]} numberOfLines={1}>
                  {plan?.name || `Plano de ${firstName}`}
                </Text>
              </View>
              <TouchableOpacity
                style={[styles.swapPill, { borderColor: theme.cardBorder }]}
                onPress={onBack}
                activeOpacity={0.75}
                accessibilityLabel="Trocar aluno"
              >
                <Ionicons name="swap-horizontal" size={14} color={theme.text} />
                <Text style={[styles.swapText, { color: theme.text }]}>Trocar</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.planStats}>
              <View style={styles.planStat}>
                <Text style={styles.planStatLabel}>Validade</Text>
                <Text style={[styles.planStatValue, { color: planExpired ? "#EF4444" : theme.text }]} numberOfLines={1}>
                  {plan ? formatTrainingDate(plan.validUntil) : "Sem plano"}
                </Text>
              </View>
              <View style={styles.planStat}>
                <Text style={styles.planStatLabel}>Liberadas</Text>
                <Text style={[styles.planStatValue, { color: theme.text }]}>
                  {releasedCount}/{total}
                </Text>
              </View>
              <View style={styles.planStat}>
                <Text style={styles.planStatLabel}>Frequência</Text>
                <Text style={[styles.planStatValue, { color: theme.text }]}>
                  {plan?.frequencyPerWeek ? `${plan.frequencyPerWeek}x/sem` : "—"}
                </Text>
              </View>
            </View>

            <View style={styles.track}>
              <View style={[styles.trackFill, { width: `${releasedPercent}%`, backgroundColor: brandColor }]} />
            </View>

            {total > 0 ? (
              <View style={styles.chipRow}>
                {items.map((item) => {
                  const v = getActiveVersion(item);
                  const status = getSessionEffectiveStatus(item);
                  const open = status === "liberado";
                  return (
                    <TouchableOpacity
                      key={item.id}
                      style={[styles.chip, { borderColor: open ? brandColor : theme.cardBorder }]}
                      onPress={() => onToggleRelease(item)}
                      disabled={!getReleaseAction(status) || busySessionId === item.id}
                      activeOpacity={0.75}
                      accessibilityLabel={`${v.identifier || v.name}: ${STATUS[status].label}. Toque para alternar liberação`}
                    >
                      <Ionicons
                        name={open ? "lock-open" : "lock-closed"}
                        size={12}
                        color={open ? brandColor : "#8A8A8A"}
                      />
                      <Text style={[styles.chipText, { color: open ? theme.text : "#8A8A8A" }]} numberOfLines={1}>
                        {(v.identifier || v.name || "Treino").slice(0, 10)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : null}
          </View>
        </HomeReveal>

        {/* Atalhos */}
        <HomeReveal index={1}>
          <TouchableOpacity
            style={[styles.newButton, { backgroundColor: brandColor }]}
            onPress={onCreateNew}
            activeOpacity={0.75}
            accessibilityLabel="Novo treino"
          >
            <Ionicons name="add" size={18} color="#FFFFFF" />
            <Text style={[styles.shortcutText, { color: "#FFFFFF" }]}>Novo treino para {firstName}</Text>
          </TouchableOpacity>
          <View style={styles.grid}>
            <TouchableOpacity
              style={[styles.shortcut, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
              onPress={onOpenTemplates}
              activeOpacity={0.75}
              accessibilityLabel="Treinos padrões"
            >
              <Ionicons name="albums-outline" size={18} color={brandColor} />
              <Text style={[styles.shortcutText, { color: theme.text }]}>Treinos padrões</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.shortcut, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
              onPress={onOpenMyExercises}
              activeOpacity={0.75}
              accessibilityLabel="Meus exercícios"
            >
              <Ionicons name="barbell-outline" size={18} color={brandColor} />
              <Text style={[styles.shortcutText, { color: theme.text }]}>Meus exercícios</Text>
            </TouchableOpacity>
          </View>
        </HomeReveal>

        <HomeReveal index={2}>
          <SectionLabel right={pageData ? `${pageData.total} no total` : undefined}>Sessões</SectionLabel>
          {total > 3 ? (
            <View style={[styles.search, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
              <Ionicons name="search-outline" size={16} color={brandColor} />
              <TextInput
                style={[styles.searchInput, { color: theme.text }]}
                value={query}
                onChangeText={setQuery}
                placeholder="Buscar treino"
                placeholderTextColor="#666"
                autoCapitalize="none"
                accessibilityLabel="Buscar treino"
              />
              {query ? (
                <TouchableOpacity onPress={() => setQuery("")} hitSlop={8} accessibilityLabel="Limpar busca">
                  <Ionicons name="close-circle" size={16} color="#888" />
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}
        </HomeReveal>

        <HomeReveal index={3}>
          {loading && !pageData ? (
            <View style={styles.state}>
              <ActivityIndicator color={brandColor} />
              <Text style={styles.stateText}>Carregando treinos...</Text>
            </View>
          ) : total === 0 ? (
            <View style={[styles.card, styles.empty, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
              <IconTile name="barbell-outline" color={brandColor} />
              <Text style={[styles.emptyTitle, { color: theme.text }]}>Nenhum treino ainda</Text>
              <Text style={styles.stateText}>Crie o primeiro treino para {studentName}.</Text>
              <TouchableOpacity style={[styles.pillButton, { backgroundColor: brandColor }]} onPress={onCreateNew} activeOpacity={0.75}>
                <Text style={styles.pillButtonText}>Criar treino</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={{ gap: 10 }}>
              {filtered.map((item) => (
                <SessionCard
                  key={item.id}
                  item={item}
                  theme={theme}
                  brandColor={brandColor}
                  busy={busySessionId === item.id}
                  onOpen={onOpenSession}
                  onDuplicate={onDuplicateSession}
                  onDelete={onDeleteSession}
                  onToggleRelease={onToggleRelease}
                />
              ))}
              {filtered.length === 0 ? <Text style={styles.stateText}>Nenhum treino encontrado.</Text> : null}
            </View>
          )}

          {pageData && pageData.totalPages > 1 ? (
            <View style={styles.pagination}>
              <TouchableOpacity
                style={[styles.pageBtn, { borderColor: theme.cardBorder }, pageData.page <= 1 && styles.disabled]}
                onPress={onPrevPage}
                disabled={pageData.page <= 1}
                activeOpacity={0.75}
              >
                <Text style={[styles.pageText, { color: theme.text }]}>Anterior</Text>
              </TouchableOpacity>
              <Text style={styles.stateText}>
                {pageData.page} de {pageData.totalPages}
              </Text>
              <TouchableOpacity
                style={[styles.pageBtn, { borderColor: theme.cardBorder }, pageData.page >= pageData.totalPages && styles.disabled]}
                onPress={onNextPage}
                disabled={pageData.page >= pageData.totalPages}
                activeOpacity={0.75}
              >
                <Text style={[styles.pageText, { color: theme.text }]}>Próxima</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </HomeReveal>
      </ScrollView>
    </View>
  );
}

function SessionCard({
  item,
  theme,
  brandColor,
  busy,
  onOpen,
  onDuplicate,
  onDelete,
  onToggleRelease,
}: {
  item: TrainingSession;
  theme: AppTheme;
  brandColor: string;
  busy: boolean;
  onOpen: (id: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string, name: string) => void;
  onToggleRelease: (session: TrainingSession) => void;
}) {
  const version = getActiveVersion(item);
  const status = getSessionEffectiveStatus(item);
  const statusInfo = STATUS[status];
  const release = getReleaseAction(status);
  const exercises = version.exercises ?? [];
  const label = (version.identifier || version.name || "T").trim().replace(/^treino\s+/i, "");
  const letter = label.charAt(0).toUpperCase() || "T";
  const preview = exercises.slice(0, 4);

  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
      <TouchableOpacity style={styles.sessionTop} onPress={() => onOpen(item.id)} activeOpacity={0.75} accessibilityLabel={`Editar ${version.name}`}>
        <View style={[styles.letter, { backgroundColor: `${brandColor}1F` }]}>
          <Text style={[styles.letterText, { color: brandColor }]}>{letter}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.sessionName, { color: theme.text }]} numberOfLines={1}>
            {version.name || version.identifier || "Treino"}
          </Text>
          <Text style={styles.sessionMeta} numberOfLines={1}>
            {exercises.length} {exercises.length === 1 ? "exercício" : "exercícios"}
            {version.estimatedDurationMinutes ? ` · ${version.estimatedDurationMinutes} min` : ""} · até {formatTrainingDate(version.validUntil)}
          </Text>
        </View>
        <View style={[styles.statusPill, { backgroundColor: `${statusInfo.color}1F` }]}>
          <Ionicons name={statusInfo.icon} size={12} color={statusInfo.color} />
          <Text style={[styles.statusText, { color: statusInfo.color }]}>{statusInfo.label}</Text>
        </View>
      </TouchableOpacity>

      {preview.length > 0 ? (
        <View style={styles.exerciseBlock}>
          {preview.map((ex, i) => (
            <View key={ex.id || i} style={styles.exerciseRow}>
              <Text style={styles.exerciseIndex}>{i + 1}</Text>
              <Text style={styles.exerciseName} numberOfLines={1}>
                {ex.name}
              </Text>
              <Text style={styles.exerciseSets}>
                {ex.plannedSets}x{ex.plannedReps}
              </Text>
            </View>
          ))}
          {exercises.length > preview.length ? (
            <Text style={styles.exerciseMore}>+{exercises.length - preview.length} exercícios</Text>
          ) : null}
        </View>
      ) : null}

      <View style={styles.actions}>
        {release ? (
          <TouchableOpacity
            style={[styles.action, { backgroundColor: `${brandColor}1F` }]}
            onPress={() => onToggleRelease(item)}
            disabled={busy}
            activeOpacity={0.75}
            accessibilityLabel={`${release.label} ${version.name}`}
          >
            {busy ? <ActivityIndicator size="small" color={brandColor} /> : <Ionicons name={release.icon} size={14} color={brandColor} />}
            <Text style={[styles.actionText, { color: brandColor }]}>{release.label}</Text>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity style={styles.action} onPress={() => onOpen(item.id)} activeOpacity={0.75} accessibilityLabel={`Editar ${version.name}`}>
          <Ionicons name="create-outline" size={14} color={theme.text} />
          <Text style={[styles.actionText, { color: theme.text }]}>Editar</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.action} onPress={() => onDuplicate(item.id)} activeOpacity={0.75} accessibilityLabel={`Duplicar ${version.name}`}>
          <Ionicons name="copy-outline" size={14} color={theme.text} />
          <Text style={[styles.actionText, { color: theme.text }]}>Duplicar</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.action, styles.actionIconOnly]}
          onPress={() => onDelete(item.id, version.name)}
          activeOpacity={0.75}
          accessibilityLabel={`Excluir ${version.name}`}
        >
          <Ionicons name="trash-outline" size={15} color="#FF5A5A" />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  card: { borderRadius: 20, borderWidth: 1, padding: 14 },
  planTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  eyebrow: { color: "#8A8A8A", fontSize: 10, fontWeight: "800", letterSpacing: 1.2 },
  planName: { fontSize: 17, fontWeight: "800", marginTop: 2 },
  swapPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  swapText: { fontSize: 12, fontWeight: "700" },
  planStats: { flexDirection: "row", gap: 8, marginTop: 14 },
  planStat: { flex: 1, backgroundColor: "#0E0E0E", borderRadius: 12, paddingHorizontal: 10, paddingVertical: 9 },
  planStatLabel: { color: "#8A8A8A", fontSize: 11, fontWeight: "700" },
  planStatValue: { fontSize: 14, fontWeight: "800", marginTop: 3 },
  track: { height: 6, borderRadius: 999, backgroundColor: "#1F1F1F", marginTop: 12, overflow: "hidden" },
  trackFill: { height: 6, borderRadius: 999 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 12 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: "#0E0E0E",
  },
  chipText: { fontSize: 12, fontWeight: "700" },
  newButton: {
    height: 48,
    borderRadius: 999,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 12,
  },
  grid: { flexDirection: "row", justifyContent: "space-between", marginTop: 8 },
  shortcut: {
    width: "48.5%",
    height: 48,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  shortcutText: { fontSize: 13, fontWeight: "800" },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 16,
    height: 44,
    marginBottom: 10,
  },
  searchInput: { flex: 1, fontSize: 14, fontWeight: "600", paddingVertical: 0 },
  sessionTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  letter: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  letterText: { fontSize: 16, fontWeight: "900" },
  sessionName: { fontSize: 15, fontWeight: "800" },
  sessionMeta: { color: "#8A8A8A", fontSize: 12, fontWeight: "600", marginTop: 2 },
  statusPill: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
  statusText: { fontSize: 11, fontWeight: "800" },
  exerciseBlock: { backgroundColor: "#0E0E0E", borderRadius: 14, padding: 12, marginTop: 12, gap: 8 },
  exerciseRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  exerciseIndex: { color: "#6B6B6B", fontSize: 12, fontWeight: "800", width: 14 },
  exerciseName: { flex: 1, color: "#E4E4E7", fontSize: 13, fontWeight: "600" },
  exerciseSets: { color: "#8A8A8A", fontSize: 12, fontWeight: "700" },
  exerciseMore: { color: "#8A8A8A", fontSize: 12, fontWeight: "700", marginLeft: 24 },
  actions: { flexDirection: "row", gap: 6, marginTop: 12 },
  action: {
    flex: 1,
    height: 38,
    borderRadius: 999,
    backgroundColor: "#0E0E0E",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  actionIconOnly: { flex: 0, width: 38 },
  actionText: { fontSize: 12, fontWeight: "800" },
  state: { alignItems: "center", paddingVertical: 28, gap: 8 },
  stateText: { color: "#8A8A8A", fontSize: 13, fontWeight: "600", textAlign: "center" },
  empty: { alignItems: "center", gap: 10, padding: 22 },
  emptyTitle: { fontSize: 16, fontWeight: "800" },
  pillButton: { borderRadius: 999, paddingHorizontal: 18, paddingVertical: 11, marginTop: 4 },
  pillButtonText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  pagination: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 14 },
  pageBtn: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 8 },
  pageText: { fontSize: 13, fontWeight: "700" },
  disabled: { opacity: 0.4 },
});
