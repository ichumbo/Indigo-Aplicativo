import { Ionicons } from "@expo/vector-icons";
import * as WebBrowser from "expo-web-browser";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { HomeReveal } from "@/components/home-motion";
import { StandardScreenHeader } from "@/components/StandardScreenHeader";
import { useResponsiveLayout } from "@/constants/responsive";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useCurrentSession } from "@/hooks/use-current-session";
import { useTrainerBranding } from "@/hooks/use-trainer-branding";
import { getYoutubeVideoId } from "@/services/exercise-store";
import { TrainerHomeStudentSummary, getTrainerHomeDashboard } from "@/services/trainer-home-store";
import {
  createTrainingSession,
  ensureTrainingPlanForStudent,
  getTrainingDashboard,
} from "@/services/training-plan-store";
import { shareWorkoutAsPdf } from "@/services/workout-pdf-service";
import { StudentPickerSheet } from "./student-picker-sheet";
import { TemplateCard } from "./template-card";
import {
  FOCUS_ITEMS,
  LEVEL_OPTIONS,
  createTemplateDraft,
  duplicateTemplateData,
  loadTemplateUsage,
  loadTemplates,
  normalizeText,
  persistTemplateUsage,
  persistTemplates,
  sessionToTemplate,
  templateToSessionFields,
  type TemplateUsage,
  type WorkoutTemplate,
} from "./template-data";
import { TemplateEditorSheet } from "./template-editor-sheet";

const ALL = "Todos";

function notify(title: string, message: string) {
  if (Platform.OS === "web") {
    // Alert.alert não exibe nada no web.
    globalThis.alert?.(`${title}\n\n${message}`);
    return;
  }
  Alert.alert(title, message);
}

function confirmAction(title: string, message: string, confirmLabel: string, onConfirm: () => void) {
  if (Platform.OS === "web") {
    if (globalThis.confirm?.(`${title}\n\n${message}`)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: "Cancelar", style: "cancel" },
    { text: confirmLabel, style: "destructive", onPress: onConfirm },
  ]);
}

async function openVideo(url?: string) {
  if (!url) return;
  const videoId = getYoutubeVideoId(url);
  const webUrl = videoId ? `https://www.youtube.com/watch?v=${videoId}` : url;
  if (videoId) {
    try {
      const appUrl = `vnd.youtube:${videoId}`;
      if (await Linking.canOpenURL(appUrl)) {
        await Linking.openURL(appUrl);
        return;
      }
    } catch {}
  }
  try {
    await WebBrowser.openBrowserAsync(webUrl);
  } catch {
    try {
      await Linking.openURL(webUrl);
    } catch {
      notify("Vídeo indisponível", "Não foi possível abrir o vídeo.");
    }
  }
}

function exportPdf(template: WorkoutTemplate) {
  void shareWorkoutAsPdf({
    studentName: "Modelo de Treino",
    workoutInfo: {
      name: template.name,
      startDate: new Date().toISOString().slice(0, 10),
      endDate: new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10),
      notes: template.description || "",
      releaseToStudent: true,
      notifyExpiration: true,
      splitByWeekDay: false,
      recommendedDays: ["Segunda", "Quarta", "Sexta"],
    },
    exercises: (template.exercises || []).map((ex, idx) => ({
      id: ex.id || `ex-${idx}`,
      name: ex.name,
      category: ex.muscleGroup || template.focus || "Geral",
      muscleGroup: ex.muscleGroup || "Geral",
      videoUrl: ex.videoUrl,
      observation: ex.notes,
      sets: Array.from({ length: ex.sets || 3 }, (_, sIdx) => ({
        id: `s-${idx}-${sIdx}`,
        setNumber: sIdx + 1,
        reps: ex.reps || "10 a 12",
        load: ex.load || "20 kg",
        restSeconds: ex.restSeconds || 60,
      })),
    })),
  });
}

export function WorkoutTemplatesScreen() {
  const layout = useResponsiveLayout();
  const insets = useSafeAreaInsets();
  const { session, loadingSession } = useCurrentSession();
  const { theme, isDark } = useAppTheme();
  const { primaryColor } = useTrainerBranding();
  const color = primaryColor || theme.primary;
  const trainerId = session?.user.id;

  const [templates, setTemplates] = useState<WorkoutTemplate[]>([]);
  const [usage, setUsage] = useState<TemplateUsage>({});
  const [students, setStudents] = useState<TrainerHomeStudentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [query, setQuery] = useState("");
  const [focus, setFocus] = useState(ALL);
  const [level, setLevel] = useState(ALL);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [editorVisible, setEditorVisible] = useState(false);
  const [draft, setDraft] = useState<WorkoutTemplate>(() => createTemplateDraft());
  const [applyTarget, setApplyTarget] = useState<WorkoutTemplate | null>(null);
  const [applying, setApplying] = useState(false);
  const [pickSourceVisible, setPickSourceVisible] = useState(false);
  const [importing, setImporting] = useState(false);

  const load = useCallback(
    async (asRefresh = false) => {
      if (!session) return;
      if (session.user.role !== "TRAINER") {
        setError("Área disponível para profissionais.");
        setLoading(false);
        return;
      }
      if (asRefresh) setRefreshing(true);
      else setLoading(true);
      setError("");
      try {
        const [nextTemplates, nextUsage, dashboard] = await Promise.all([
          loadTemplates(session.user.id),
          loadTemplateUsage(session.user.id),
          getTrainerHomeDashboard(session.user.id).catch(() => null),
        ]);
        setTemplates(nextTemplates);
        setUsage(nextUsage);
        setStudents(dashboard?.students ?? []);
      } catch {
        setError("Não foi possível carregar os modelos.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [session]
  );

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const focusOptions = useMemo(() => {
    const known = FOCUS_ITEMS.map((f) => f.id);
    const extra = templates.map((t) => t.focus).filter((f) => f && !known.includes(f));
    const present = new Set(templates.map((t) => t.focus));
    return [ALL, ...known.filter((f) => present.has(f)), ...Array.from(new Set(extra))];
  }, [templates]);

  const filtered = useMemo(() => {
    const q = normalizeText(query);
    return templates.filter((t) => {
      if (focus !== ALL && t.focus !== focus) return false;
      if (level !== ALL && t.level !== level) return false;
      if (!q) return true;
      return (
        normalizeText(t.name).includes(q) ||
        normalizeText(t.focus).includes(q) ||
        normalizeText(t.level).includes(q) ||
        Boolean(t.exercises?.some((e) => normalizeText(e.name).includes(q) || normalizeText(e.muscleGroup).includes(q)))
      );
    });
  }, [templates, query, focus, level]);

  const studentsReached = useMemo(() => new Set(Object.values(usage).flat()).size, [usage]);
  const hasFilters = Boolean(query.trim()) || focus !== ALL || level !== ALL;

  const saveList = async (next: WorkoutTemplate[]) => {
    setTemplates(next);
    if (trainerId) await persistTemplates(trainerId, next);
  };

  const openCreate = () => {
    setDraft(createTemplateDraft());
    setEditorVisible(true);
  };

  const openEdit = useCallback((template: WorkoutTemplate) => {
    setDraft(template);
    setEditorVisible(true);
  }, []);

  const saveDraft = async () => {
    if (!draft.name.trim()) {
      notify("Nome obrigatório", "Informe o nome do modelo de treino.");
      return;
    }
    await saveList([draft, ...templates.filter((t) => t.id !== draft.id)]);
    setEditorVisible(false);
  };

  const duplicate = useCallback(
    async (template: WorkoutTemplate) => {
      const cloned = duplicateTemplateData(template);
      setTemplates((prev) => {
        const next = [cloned, ...prev];
        if (trainerId) void persistTemplates(trainerId, next);
        return next;
      });
      notify("Modelo duplicado", `"${cloned.name}" foi criado.`);
    },
    [trainerId]
  );

  const remove = useCallback(
    (template: WorkoutTemplate) => {
      confirmAction("Excluir modelo", `Excluir "${template.name}"? Os treinos já aplicados aos alunos continuam.`, "Excluir", () => {
        setTemplates((prev) => {
          const next = prev.filter((t) => t.id !== template.id);
          if (trainerId) void persistTemplates(trainerId, next);
          return next;
        });
        setEditorVisible(false);
      });
    },
    [trainerId]
  );

  const toggleExpanded = useCallback((id: string) => setExpandedId((prev) => (prev === id ? null : id)), []);
  const openApply = useCallback((template: WorkoutTemplate) => {
    if (!template.exercises?.length) {
      notify("Modelo sem exercícios", "Adicione ao menos um exercício antes de aplicar.");
      return;
    }
    setApplyTarget(template);
  }, []);

  const applyToStudents = async (studentIds: string[], publishNow: boolean) => {
    if (!trainerId || !applyTarget) return;
    setApplying(true);
    const fields = templateToSessionFields(applyTarget);
    const failed: string[] = [];
    const succeeded: string[] = [];
    for (const studentId of studentIds) {
      try {
        const plan = await ensureTrainingPlanForStudent(studentId, trainerId);
        await createTrainingSession({ planId: plan.id, ...fields, publishMode: publishNow ? "now" : "draft" }, trainerId);
        succeeded.push(studentId);
      } catch {
        failed.push(students.find((s) => s.id === studentId)?.name ?? studentId);
      }
    }
    if (succeeded.length) {
      const nextUsage = {
        ...usage,
        [applyTarget.id]: Array.from(new Set([...(usage[applyTarget.id] ?? []), ...succeeded])),
      };
      setUsage(nextUsage);
      await persistTemplateUsage(trainerId, nextUsage);
    }
    setApplying(false);
    setApplyTarget(null);
    notify(
      failed.length ? "Aplicado em parte" : "Modelo aplicado",
      [
        succeeded.length
          ? `${succeeded.length} ${succeeded.length === 1 ? "aluno recebeu" : "alunos receberam"} "${applyTarget.name}"${publishNow ? " já liberado" : " como rascunho"}.`
          : "",
        failed.length ? `Falhou para: ${failed.join(", ")}.` : "",
      ]
        .filter(Boolean)
        .join("\n")
    );
  };

  const importFromStudent = async (studentId: string) => {
    if (!trainerId) return;
    setImporting(true);
    try {
      const dashboard = await getTrainingDashboard(studentId, trainerId, "trainer", "trainer");
      const source = dashboard.nextSuggestedSession ?? dashboard.sessions[0];
      const studentName = students.find((s) => s.id === studentId)?.name ?? "aluno";
      const template = source ? sessionToTemplate(source, studentName) : null;
      setPickSourceVisible(false);
      if (!template || !template.exercises?.length) {
        notify("Sem treino para copiar", `${studentName} ainda não tem um treino com exercícios.`);
        return;
      }
      setDraft(template);
      setEditorVisible(true);
    } catch {
      setPickSourceVisible(false);
      notify("Sem treino para copiar", "Este aluno ainda não tem plano de treino.");
    } finally {
      setImporting(false);
    }
  };

  if (loadingSession || (loading && !refreshing)) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator color={color} />
        <Text style={[styles.centerText, { color: theme.textSecondary }]}>Carregando modelos...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <Ionicons name="alert-circle-outline" size={40} color={theme.textMuted} />
        <Text style={[styles.centerText, { color: theme.textSecondary }]}>{error}</Text>
        <TouchableOpacity activeOpacity={0.75} style={[styles.retry, { backgroundColor: color }]} onPress={() => load()}>
          <Text style={styles.retryText}>Tentar novamente</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const bottomBarHeight = 50 + 16 + Math.max(insets.bottom, 12);

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />
      <StandardScreenHeader
        title="Treinos padrões"
        onBack={() => router.back()}
        actions={[{ icon: "add", onPress: openCreate, accessibilityLabel: "Novo modelo" }]}
      />

      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingHorizontal: layout.horizontalPadding, paddingBottom: bottomBarHeight + 16, maxWidth: layout.contentMaxWidth },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={color} />}
      >
        <HomeReveal index={0}>
          <View style={styles.summaryRow}>
            <Summary value={templates.length} label={templates.length === 1 ? "modelo" : "modelos"} theme={theme} />
            <Summary value={templates.reduce((acc, t) => acc + (t.exercises?.length ?? 0), 0)} label="exercícios" theme={theme} />
            <Summary value={studentsReached} label={studentsReached === 1 ? "aluno atendido" : "alunos atendidos"} theme={theme} />
          </View>
        </HomeReveal>

        <HomeReveal index={1}>
          <View style={[styles.search, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
            <Ionicons name="search-outline" size={18} color={color} />
            <TextInput
              style={[styles.searchInput, { color: theme.text }]}
              value={query}
              onChangeText={setQuery}
              placeholder="Buscar por nome, objetivo ou exercício"
              placeholderTextColor={theme.textMuted}
              autoCapitalize="none"
              returnKeyType="search"
            />
            {query ? (
              <TouchableOpacity activeOpacity={0.75} onPress={() => setQuery("")} accessibilityLabel="Limpar busca">
                <Ionicons name="close-circle" size={18} color={theme.textMuted} />
              </TouchableOpacity>
            ) : null}
          </View>

          <PillRail options={focusOptions} active={focus} onChange={setFocus} color={color} theme={theme} />
          <PillRail options={[ALL, ...LEVEL_OPTIONS.filter((l) => l !== ALL)]} active={level} onChange={setLevel} color={color} theme={theme} labelForAll="Todos os níveis" />
        </HomeReveal>

        {students.length ? (
          <HomeReveal index={2}>
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={() => setPickSourceVisible(true)}
              style={[styles.shortcut, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
            >
              <View style={[styles.iconSquare, { backgroundColor: `${color}1F` }]}>
                <Ionicons name="git-branch-outline" size={17} color={color} />
              </View>
              <View style={styles.shortcutCopy}>
                <Text style={[styles.shortcutTitle, { color: theme.text }]} numberOfLines={1}>
                  Criar a partir de um aluno
                </Text>
                <Text style={[styles.shortcutText, { color: theme.textSecondary }]} numberOfLines={2}>
                  Copia o treino atual do aluno para um novo modelo.
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={theme.textMuted} />
            </TouchableOpacity>
          </HomeReveal>
        ) : null}

        <Text style={[styles.count, { color: theme.textMuted }]}>
          {filtered.length} {filtered.length === 1 ? "modelo" : "modelos"}
          {hasFilters ? " encontrados" : ""}
        </Text>

        {filtered.length === 0 ? (
          <View style={[styles.empty, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
            <View style={[styles.iconSquare, { backgroundColor: `${color}1F` }]}>
              <Ionicons name={hasFilters ? "search-outline" : "albums-outline"} size={17} color={color} />
            </View>
            <Text style={[styles.emptyTitle, { color: theme.text }]}>
              {hasFilters ? "Nenhum modelo com esses filtros" : "Nenhum modelo ainda"}
            </Text>
            <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
              {hasFilters ? "Limpe a busca ou troque o objetivo." : "Crie um modelo e aplique a vários alunos com um toque."}
            </Text>
            <TouchableOpacity
              activeOpacity={0.75}
              style={[styles.emptyButton, { backgroundColor: color }]}
              onPress={
                hasFilters
                  ? () => {
                      setQuery("");
                      setFocus(ALL);
                      setLevel(ALL);
                    }
                  : openCreate
              }
            >
              <Ionicons name={hasFilters ? "refresh" : "add"} size={17} color="#FFFFFF" />
              <Text style={styles.emptyButtonText}>{hasFilters ? "Limpar filtros" : "Criar primeiro modelo"}</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.list}>
            {filtered.map((template, index) => (
              <HomeReveal key={template.id} index={Math.min(index + 3, 8)}>
                <TemplateCard
                  template={template}
                  usageCount={usage[template.id]?.length ?? 0}
                  expanded={expandedId === template.id}
                  color={color}
                  theme={theme}
                  onToggle={toggleExpanded}
                  onApply={openApply}
                  onDuplicate={duplicate}
                  onEdit={openEdit}
                  onDelete={remove}
                  onPdf={exportPdf}
                  onOpenVideo={openVideo}
                />
              </HomeReveal>
            ))}
          </View>
        )}
      </ScrollView>

      <View
        style={[
          styles.bottomBar,
          { backgroundColor: theme.background, borderTopColor: theme.cardBorder, paddingBottom: Math.max(insets.bottom, 12), paddingHorizontal: layout.horizontalPadding },
        ]}
      >
        <TouchableOpacity activeOpacity={0.75} style={[styles.newButton, { backgroundColor: color }]} onPress={openCreate}>
          <Ionicons name="add" size={20} color="#FFFFFF" />
          <Text style={styles.newButtonText}>Novo modelo</Text>
        </TouchableOpacity>
      </View>

      <TemplateEditorSheet
        visible={editorVisible}
        draft={draft}
        isExisting={templates.some((t) => t.id === draft.id)}
        color={color}
        onChange={setDraft}
        onClose={() => setEditorVisible(false)}
        onSave={saveDraft}
        onDelete={remove}
      />

      <StudentPickerSheet
        selectionMode="multiple"
        visible={Boolean(applyTarget)}
        title="Aplicar modelo"
        subtitle={applyTarget ? `"${applyTarget.name}" vira um treino novo no plano de cada aluno.` : undefined}
        students={students}
        alreadyApplied={applyTarget ? usage[applyTarget.id] : undefined}
        color={color}
        busy={applying}
        onClose={() => setApplyTarget(null)}
        onConfirm={applyToStudents}
      />

      <StudentPickerSheet
        selectionMode="single"
        visible={pickSourceVisible}
        title="Copiar treino de um aluno"
        subtitle="Escolha o aluno. O treino atual dele abre no editor como novo modelo."
        students={students}
        color={color}
        busy={importing}
        onClose={() => setPickSourceVisible(false)}
        onConfirm={importFromStudent}
      />
    </View>
  );
}

function Summary({ value, label, theme }: { value: number; label: string; theme: ReturnType<typeof useAppTheme>["theme"] }) {
  return (
    <View style={[styles.summary, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
      <Text style={[styles.summaryValue, { color: theme.text }]} numberOfLines={1}>
        {value}
      </Text>
      <Text style={[styles.summaryLabel, { color: theme.textSecondary }]} numberOfLines={2}>
        {label}
      </Text>
    </View>
  );
}

function PillRail({
  options,
  active,
  onChange,
  color,
  theme,
  labelForAll,
}: {
  options: string[];
  active: string;
  onChange: (value: string) => void;
  color: string;
  theme: ReturnType<typeof useAppTheme>["theme"];
  labelForAll?: string;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail} style={styles.railWrap}>
      {options.map((option) => {
        const isActive = active === option;
        return (
          <TouchableOpacity
            key={option}
            activeOpacity={0.75}
            onPress={() => onChange(option)}
            style={[styles.pill, { borderColor: theme.cardBorder }, isActive && { backgroundColor: color, borderColor: color }]}
            accessibilityRole="button"
            accessibilityState={{ selected: isActive }}
          >
            <Text style={[styles.pillText, { color: isActive ? "#FFFFFF" : theme.textSecondary }]}>
              {option === ALL && labelForAll ? labelForAll : option}
            </Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 12 },
  centerText: { fontSize: 14, textAlign: "center" },
  retry: { borderRadius: 999, paddingHorizontal: 18, height: 44, justifyContent: "center" },
  retryText: { color: "#FFFFFF", fontWeight: "800" },
  scroll: { paddingTop: 14, width: "100%", alignSelf: "center" },
  summaryRow: { flexDirection: "row", gap: 8 },
  summary: { flex: 1, minWidth: 0, borderRadius: 18, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 12 },
  summaryValue: { fontSize: 22, fontWeight: "800", letterSpacing: -0.6 },
  summaryLabel: { fontSize: 11.5, fontWeight: "600", marginTop: 1 },
  search: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 18, borderWidth: 1, paddingHorizontal: 14, minHeight: 48, marginTop: 14 },
  searchInput: { flex: 1, fontSize: 14.5, paddingVertical: 10 },
  railWrap: { marginTop: 10, marginHorizontal: -4 },
  rail: { gap: 8, paddingHorizontal: 4 },
  pill: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 14, height: 34, justifyContent: "center" },
  pillText: { fontSize: 13, fontWeight: "700" },
  shortcut: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 20, borderWidth: 1, padding: 14, marginTop: 14 },
  iconSquare: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  shortcutCopy: { flex: 1, minWidth: 0 },
  shortcutTitle: { fontSize: 14.5, fontWeight: "800" },
  shortcutText: { fontSize: 12.5, marginTop: 2, lineHeight: 17 },
  count: { fontSize: 12, fontWeight: "700", marginTop: 18, marginBottom: 10, letterSpacing: 0.3, textTransform: "uppercase" },
  list: { gap: 12 },
  empty: { borderRadius: 20, borderWidth: 1, padding: 20, alignItems: "center", gap: 8 },
  emptyTitle: { fontSize: 16, fontWeight: "800", textAlign: "center", marginTop: 4 },
  emptyText: { fontSize: 13, textAlign: "center", lineHeight: 18 },
  emptyButton: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, paddingHorizontal: 18, height: 44, marginTop: 8 },
  emptyButtonText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  bottomBar: { position: "absolute", left: 0, right: 0, bottom: 0, paddingTop: 12, borderTopWidth: 1 },
  newButton: { height: 50, borderRadius: 999, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, width: "100%", maxWidth: 640, alignSelf: "center" },
  newButtonText: { color: "#FFFFFF", fontSize: 15.5, fontWeight: "800" },
});
