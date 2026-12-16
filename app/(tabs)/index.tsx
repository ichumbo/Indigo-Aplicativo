import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Linking,
  Modal,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { useResponsiveLayout } from "@/constants/responsive";
import { useCurrentSession } from "@/hooks/use-current-session";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useTrainerBranding } from "@/hooks/use-trainer-branding";
import { signOut } from "@/services/auth-store";
import {
  STUDENT_STATUS_OPTIONS,
  StudentStatus,
  getWhatsAppUrl,
  updateStudentStatus,
} from "@/services/student-profile-store";
import {
  getSubscriptionForUser,
  validateStudentAdditionAllowed,
  SubscriptionRecord,
} from "@/services/subscription-service";
import { PaywallModal } from "@/components/PaywallModal";
import { AIAssistantModal } from "@/components/AIAssistantModal";
import { AppMiniMenu } from "@/components/AppMiniMenu";
import { TrainerConconiProtocolModal } from "@/components/trainer-conconi-protocol-modal";
import { HomeReveal } from "@/components/home-motion";
import { TrainerHomeHeader } from "@/components/trainer-home/trainer-home-header";
import { TrainerTodayHero, TrainerTodayHeroItem } from "@/components/trainer-home/trainer-today-hero";
import {
  TrainerAttentionList,
  TrainerQuickAction,
  TrainerQuickActions,
  TrainerLinkRow,
  TrainerLinkSection,
  TrainerSummaryGrid,
  TrainerToolsSection,
} from "@/components/trainer-home/trainer-home-sections";
import {
  STUDENT_FILTER_LABELS,
  STUDENT_SORT_LABELS,
  TrainerHomeDashboard,
  TrainerHomeRoute,
  TrainerHomeShortcut,
  TrainerHomeShortcutId,
  TrainerHomeSort,
  TrainerHomeStudentFilter,
  TrainerHomeStudentSummary,
  TrainerHomeTodayIndicator,
  TrainerHomeTodayIndicatorId,
  getTrainerHomeDashboard,
  restoreTrainerHomeShortcutDefaults,
  restoreTrainerHomeTodayIndicatorDefaults,
  saveTrainerHomeShortcutIds,
  saveTrainerHomeTodayIndicatorIds,
  sortTrainerHomeStudents,
  studentMatchesHomeFilter,
} from "@/services/trainer-home-store";
import { createThemedStyleSheet, brandRgba } from "@/services/theme-store";
import { OnboardingModal } from "@/components/OnboardingModal";
import { TourTarget } from "@/components/onboarding/tour-target";
import { useTourScroller } from "@/components/onboarding/onboarding-store";

const PAGE_SIZE = 12;
const QUICK_ACTION_SHORTCUT_IDS = new Set<TrainerHomeShortcutId>(["agenda", "workout-models", "reassessments", "assessments", "expirations", "frequency", "evolution"]);

export default function HomeScreen() {
  const tourScrollRef = useTourScroller("index");
  const layout = useResponsiveLayout();
  const { session, loadingSession } = useCurrentSession();
  const { theme, isDark } = useAppTheme();
  const { branding, logoSource } = useTrainerBranding();
  const brandColor = branding.primaryColor || theme.primary;
  const [dashboard, setDashboard] = useState<TrainerHomeDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [activeFilters, setActiveFilters] = useState<TrainerHomeStudentFilter[]>(["all"]);
  const [sortBy, setSortBy] = useState<TrainerHomeSort>("priority");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [showAllShortcuts, setShowAllShortcuts] = useState(false);
  const [filtersVisible, setFiltersVisible] = useState(false);
  const [summaryEditorVisible, setSummaryEditorVisible] = useState(false);
  const [shortcutEditorVisible, setShortcutEditorVisible] = useState(false);
  const [accountMenuVisible, setAccountMenuVisible] = useState(false);
  const [agendaVisible, setAgendaVisible] = useState(false);
  const [registrationVisible, setRegistrationVisible] = useState(false);
  const [paywallVisible, setPaywallVisible] = useState(false);
  const [aiModalVisible, setAiModalVisible] = useState(false);
  const [subscription, setSubscription] = useState<SubscriptionRecord | null>(null);
  const [selectedStudent, setSelectedStudent] = useState<TrainerHomeStudentSummary | null>(null);
  const [statusModalStudent, setStatusModalStudent] = useState<TrainerHomeStudentSummary | null>(null);
  const [conconiModalVisible, setConconiModalVisible] = useState(false);

  const loadDashboard = useCallback(async (asRefresh = false) => {
    if (!session) return;
    if (asRefresh) setRefreshing(true);
    else if (!dashboard) setLoading(true);
    setError("");

    try {
      const [nextDashboard, sub] = await Promise.all([
        getTrainerHomeDashboard(session.user.id),
        getSubscriptionForUser(session.user.id, session.user.name, session.user.email),
      ]);
      setDashboard(nextDashboard);
      setSubscription(sub);
      setActiveFilters((current) => current.length ? current : [nextDashboard.preferences.savedStudentFilter ?? "all"]);
      setSortBy((current) => current ?? nextDashboard.preferences.savedSort ?? "priority");
    } catch {
      setError("Nao foi possivel carregar a central do treinador.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [session]);

  useFocusEffect(
    useCallback(() => {
      loadDashboard();
    }, [loadDashboard])
  );

  useEffect(() => {
    const timeout = setTimeout(() => setDebouncedQuery(query), 220);
    return () => clearTimeout(timeout);
  }, [query]);

  const filteredStudents = useMemo(() => {
    if (!dashboard) return [];
    const search = normalizeSearch(debouncedQuery);
    const normalizedFilters = activeFilters.includes("all") ? ["all"] as TrainerHomeStudentFilter[] : activeFilters;
    const matched = dashboard.students.filter((student) => {
      if (search && !student.searchText.includes(search)) return false;
      return normalizedFilters.every((filter) => studentMatchesHomeFilter(student, filter));
    });

    return sortTrainerHomeStudents(matched, sortBy);
  }, [activeFilters, dashboard, debouncedQuery, sortBy]);

  const visibleStudents = filteredStudents.slice(0, visibleCount);
  // Atalhos que já aparecem em "Atalhos rápidos" não se repetem em "Mais ferramentas".
  const toolShortcuts = dashboard
    ? dashboard.shortcuts.filter((shortcut) => !QUICK_ACTION_SHORTCUT_IDS.has(shortcut.id))
    : [];
  const displayedShortcuts = showAllShortcuts ? toolShortcuts : toolShortcuts.slice(0, 8);

  const attentionStudents = useMemo(() => {
    if (!dashboard) return [];
    return dashboard.students
      .filter(
        (s) =>
          s.hasPain ||
          s.hasFeedbackPending ||
          s.hasNoWorkout ||
          s.hasWorkoutExpiring ||
          s.hasAbsentRecently
      )
      .sort((a, b) => b.priorityScore - a.priorityScore);
  }, [dashboard]);

  const openNewStudent = async () => {
    if (!session) return;
    const canAdd = await validateStudentAdditionAllowed(session.user.id, dashboard?.students.length || 0);
    if (!canAdd.allowed) {
      setPaywallVisible(true);
      return;
    }
    setRegistrationVisible(true);
  };

  const setSingleFilter = (filter: TrainerHomeStudentFilter) => {
    setActiveFilters([filter]);
    setVisibleCount(PAGE_SIZE);
  };

  const toggleFilter = (filter: TrainerHomeStudentFilter) => {
    setActiveFilters((current) => {
      if (filter === "all") return ["all"];
      const withoutAll = current.filter((item) => item !== "all");
      const next = withoutAll.includes(filter)
        ? withoutAll.filter((item) => item !== filter)
        : [...withoutAll, filter];
      return next.length ? next : ["all"];
    });
    setVisibleCount(PAGE_SIZE);
  };

  const clearFilters = () => {
    setQuery("");
    setDebouncedQuery("");
    setActiveFilters(["all"]);
    setSortBy("priority");
    setVisibleCount(PAGE_SIZE);
  };

  const navigateToRoute = (route: TrainerHomeRoute, studentId?: string) => {
    if (route === "/profile" && studentId) {
      router.push({ pathname: "/profile" as never, params: { studentId } });
      return;
    }
    router.push(route as never);
  };

  const handleShortcut = (shortcut: TrainerHomeShortcut) => {
    if (shortcut.id === "agenda") {
      router.push("/trainer-agenda" as never);
      return;
    }
    if (shortcut.action === "route" && shortcut.route) {
      navigateToRoute(shortcut.route);
      return;
    }
    if (shortcut.action === "filter" && shortcut.filter) {
      setSingleFilter(shortcut.filter);
      return;
    }
    if (shortcut.modal === "agenda") router.push("/trainer-agenda" as never);
    if (shortcut.modal === "registration") {
      if (!session) return;
      void (async () => {
        const canAdd = await validateStudentAdditionAllowed(session.user.id, dashboard?.students.length || 0);
        if (!canAdd.allowed) {
          setPaywallVisible(true);
          return;
        }
        setRegistrationVisible(true);
      })();
    }
  };

  const handleIndicator = (indicator: TrainerHomeTodayIndicator) => {
    if (indicator.id === "appointments") {
      router.push("/trainer-agenda" as never);
      return;
    }
    if (indicator.action === "route" && indicator.route) {
      navigateToRoute(indicator.route);
      return;
    }
    if (indicator.action === "filter" && indicator.filter) {
      setSingleFilter(indicator.filter);
      return;
    }
    if (indicator.modal === "agenda") {
      router.push("/trainer-agenda" as never);
      return;
    }
  };

  const openWhatsApp = async (student: TrainerHomeStudentSummary) => {
    const url = getWhatsAppUrl(student.whatsapp ?? student.phone);
    if (!url) {
      Alert.alert("WhatsApp invalido", "Revise o telefone do aluno antes de iniciar contato.");
      return;
    }

    Alert.alert("Abrir WhatsApp", `Iniciar conversa com ${student.name}?`, [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Abrir",
        onPress: async () => {
          const supported = await Linking.canOpenURL(url);
          if (!supported) {
            Alert.alert("Nao foi possivel abrir", "Verifique se ha navegador ou WhatsApp disponivel.");
            return;
          }
          await Linking.openURL(url);
        },
      },
    ]);
  };

  const confirmStatusChange = (student: TrainerHomeStudentSummary, status: StudentStatus) => {
    if (student.status === status) return;
    const nextLabel = STUDENT_STATUS_OPTIONS.find((item) => item.value === status)?.label ?? status;
    Alert.alert(
      "Alterar status",
      `Alterar ${student.name} para ${nextLabel}? O historico de avaliacoes, treinos e feedbacks sera preservado.`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Confirmar",
          onPress: () => {
            void saveStatus(student, status);
          },
        },
      ]
    );
  };

  const saveStatus = async (student: TrainerHomeStudentSummary, status: StudentStatus) => {
    if (!session) return;
    setSaving(true);
    try {
      await updateStudentStatus(student.id, status, session.user.id, "trainer");
      setStatusModalStudent(null);
      setSelectedStudent(null);
      await loadDashboard(true);
    } catch (statusError) {
      Alert.alert("Nao foi possivel alterar", statusError instanceof Error ? statusError.message : "Tente novamente.");
    } finally {
      setSaving(false);
    }
  };

  const saveShortcuts = async (shortcutIds: TrainerHomeShortcutId[]) => {
    if (!session) return;
    setSaving(true);
    try {
      await saveTrainerHomeShortcutIds(shortcutIds, session.user.id);
      await loadDashboard(true);
    } finally {
      setSaving(false);
    }
  };

  const restoreShortcuts = async () => {
    if (!session) return;
    setSaving(true);
    try {
      await restoreTrainerHomeShortcutDefaults(session.user.id);
      await loadDashboard(true);
    } finally {
      setSaving(false);
    }
  };

  const saveTodayIndicators = async (todayIndicatorIds: TrainerHomeTodayIndicatorId[]) => {
    if (!session) return;
    setSaving(true);
    try {
      await saveTrainerHomeTodayIndicatorIds(todayIndicatorIds, session.user.id);
      await loadDashboard(true);
    } finally {
      setSaving(false);
    }
  };

  const restoreTodayIndicators = async () => {
    if (!session) return;
    setSaving(true);
    try {
      await restoreTrainerHomeTodayIndicatorDefaults(session.user.id);
      await loadDashboard(true);
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    router.replace("/login" as never);
  };

  if (loadingSession || !session || !dashboard) {
    if (error && !dashboard) {
      return (
        <View style={styles.centerState}>
          <Ionicons name="alert-circle-outline" size={42} color="#ff4444" />
          <Text style={styles.centerTitle}>Falha ao carregar</Text>
          <Text style={styles.centerText}>{error || "Central indisponivel."}</Text>
          <TouchableOpacity style={[styles.primaryButton, { backgroundColor: theme.primary }]} onPress={() => loadDashboard()}>
            <Text style={[styles.primaryButtonText, { color: theme.brand.onPrimary }]}>Tentar novamente</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return <HomeLoading />;
  }

  const isPro = subscription?.plan === "PRO";
  const displayName = branding.displayName || dashboard.trainer.name || "Personal";
  const firstName = displayName.trim().split(/\s+/)[0] || "Personal";
  const todayLabel = new Date().toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "short" }).replace(/\./g, "");
  const urgentPendingCount = dashboard.pendings.filter((p) => p.priority === "critical" || p.priority === "expired").length;
  const heroItems: TrainerTodayHeroItem[] = [
    { id: "feedbacks", label: "Feedbacks pendentes", value: dashboard.filterCounts["feedback-pending"] ?? 0, onPress: () => navigateToRoute("/trainer-feedback-hub") },
    { id: "reassessments", label: "Reavaliações", value: dashboard.filterCounts["reassessment-pending"] ?? 0, onPress: () => navigateToRoute("/trainer-reassessments") },
    { id: "expiring", label: "Treinos vencendo", value: dashboard.filterCounts["workout-expiring"] ?? 0, onPress: () => navigateToRoute("/trainer-expirations") },
    { id: "absent", label: "Alunos parados", value: dashboard.filterCounts["absent-recently"] ?? 0, onPress: () => navigateToRoute("/trainer-attention?view=parados") },
  ];
  const catalogValue = (id: TrainerHomeTodayIndicatorId) => dashboard.todayCatalog.find((item) => item.id === id)?.value ?? 0;
  const appointmentsToday = catalogValue("appointments");
  const quickActions: TrainerQuickAction[] = [
    { id: "new-student", icon: "person-add", title: "Novo aluno", detail: "Cadastrar", onPress: () => router.navigate("/students" as never) },
    { id: "new-workout", icon: "barbell", title: "Montar treino", detail: "Prescrever", onPress: () => router.push("/training" as never) },
    { id: "templates", icon: "library", title: "Treinos padrões", detail: "Modelos prontos", onPress: () => navigateToRoute("/trainer-workout-templates") },
    { id: "messages", icon: "chatbubbles", title: "Mensagens", detail: "Conversas e avisos", onPress: () => router.push("/messages" as never) },
  ];
  const routineRows: TrainerLinkRow[] = [
    { id: "agenda", icon: "calendar-outline", title: "Agenda", detail: "Hoje e próximos horários", badge: appointmentsToday, onPress: () => router.push("/trainer-agenda" as never) },
    { id: "reassessments", icon: "repeat-outline", title: "Reavaliações", detail: "Vencidas e próximas", badge: dashboard.filterCounts["reassessment-pending"] ?? 0, onPress: () => navigateToRoute("/trainer-reassessments") },
    { id: "expirations", icon: "time-outline", title: "Vencimentos", detail: "Treinos, avaliações e documentos", badge: dashboard.filterCounts["workout-expiring"] ?? 0, onPress: () => navigateToRoute("/trainer-expirations") },
    { id: "finance", icon: "wallet-outline", title: "Financeiro", detail: "Mensalidades e cobranças", onPress: () => navigateToRoute("/trainer-finance") },
    { id: "checkins", icon: "pulse-outline", title: "Check-ins", detail: "Sono, dor e alertas da semana", onPress: () => navigateToRoute("/trainer-checkins") },
  ];
  const performanceRows: TrainerLinkRow[] = [
    { id: "frequency", icon: "pulse-outline", title: "Frequência", detail: "Aderência e ausências", onPress: () => navigateToRoute("/trainer-ranking-frequency") },
    { id: "evolution", icon: "analytics-outline", title: "Evolução", detail: "Carga, volume e desempenho", onPress: () => navigateToRoute("/trainer-ranking-evolution") },
  ];

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />

      <FlatList
        ref={tourScrollRef as never}
        style={[styles.list, { backgroundColor: theme.background }]}
        data={[] as TrainerHomeStudentSummary[]}
        keyExtractor={(item) => item.id}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={[
          styles.listContent,
          {
            paddingTop: layout.topPadding,
            paddingHorizontal: layout.horizontalPadding,
            paddingBottom: layout.tabBarContentPadding,
            maxWidth: layout.contentMaxWidth,
          },
        ]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadDashboard(true)} tintColor={brandColor} />}
        ListHeaderComponent={
          <View>
            <HomeReveal index={0}>
              <TourTarget id="home.header">
              <TrainerHomeHeader
                logoSource={logoSource}
                brandColor={brandColor}
                firstName={firstName}
                avatar={branding.avatarUrl || dashboard.trainer.avatar}
                unreadNotifications={dashboard.unreadNotifications}
                planLabel={isPro ? "PRO" : `FREE • ${dashboard.students.length}/1`}
                isPro={isPro}
                onNotifications={() => navigateToRoute("/notifications")}
                onMenu={() => setAccountMenuVisible(true)}
                onProfile={() => navigateToRoute("/profile")}
                onPlan={() => setPaywallVisible(true)}
                onAgenda={() => router.push("/trainer-agenda" as never)}
                searchStudents={dashboard.students}
              />
              </TourTarget>
            </HomeReveal>

            {dashboard.partialErrors.length ? (
              <View style={styles.partialError}>
                <Ionicons name="warning-outline" size={16} color="#EF4444" />
                <Text style={styles.partialErrorText}>Alguns dados nao carregaram, mas a lista de alunos segue disponivel.</Text>
              </View>
            ) : undefined}

            <HomeReveal index={1}>
              <TourTarget id="home.today">
              <TrainerTodayHero
                brandColor={brandColor}
                dateLabel={todayLabel}
                activeStudents={dashboard.filterCounts.active ?? 0}
                pendingCount={dashboard.pendings.length}
                urgentCount={urgentPendingCount}
                items={heroItems}
                onReview={() => router.push("/trainer-attention" as never)}
              />
              </TourTarget>
            </HomeReveal>

            {appointmentsToday > 0 ? (
              <HomeReveal index={2}>
                <TrainerLinkSection
                  title="Agenda do dia"
                  brandColor={brandColor}
                  rows={[{ id: "today-agenda", icon: "calendar", title: `${appointmentsToday} ${appointmentsToday === 1 ? "atendimento" : "atendimentos"} hoje`, detail: "Ver horários e alunos", onPress: () => router.push("/trainer-agenda" as never) }]}
                />
              </HomeReveal>
            ) : undefined}

            <HomeReveal index={2}>
              <TrainerAttentionList
                students={attentionStudents.slice(0, 4)}
                total={attentionStudents.length}
                queueCount={dashboard.pendings.length}
                brandColor={brandColor}
                onOpenStudent={(student) => navigateToRoute("/profile", student.id)}
                onOpenQueue={() => router.push("/trainer-attention" as never)}
              />
            </HomeReveal>

            <HomeReveal index={3}>
              <TrainerQuickActions actions={quickActions} brandColor={brandColor} />
            </HomeReveal>

            <HomeReveal index={4}>
              <TrainerLinkSection title="Rotina" rows={routineRows} brandColor={brandColor} />
            </HomeReveal>

            <HomeReveal index={5}>
              <TrainerLinkSection title="Desempenho" rows={performanceRows} brandColor={brandColor} />
            </HomeReveal>

            <HomeReveal index={6}>
              <TrainerSummaryGrid
                indicators={dashboard.today}
                brandColor={brandColor}
                onPressIndicator={handleIndicator}
                onCustomize={() => setSummaryEditorVisible(true)}
              />
            </HomeReveal>

            <HomeReveal index={7}>
              <TrainerToolsSection
                shortcuts={displayedShortcuts}
                totalShortcuts={toolShortcuts.length}
                showAll={showAllShortcuts}
                brandColor={brandColor}
                onPressShortcut={handleShortcut}
                onToggleAll={() => setShowAllShortcuts((value) => !value)}
                onCustomize={() => setShortcutEditorVisible(true)}
                onAerobic={() => router.push("/aerobic-protocols" as never)}
              />
            </HomeReveal>

            {/* Lista/busca/filtros de alunos foram para a aba "Alunos" */}
            <HomeReveal index={8}>
              <TouchableOpacity
                style={[styles.filterButton, { backgroundColor: theme.card, borderColor: theme.cardBorder, marginTop: 14, flex: 0, borderRadius: 999 }]}
                onPress={() => router.navigate("/students" as never)}
                activeOpacity={0.75}
                accessibilityRole="button"
              >
                <Ionicons name="people-outline" size={18} color={brandColor} />
                <Text style={[styles.filterButtonText, { color: theme.text }]}>
                  Ver todos os alunos ({dashboard.students.length})
                </Text>
              </TouchableOpacity>
            </HomeReveal>
          </View>
        }
        renderItem={({ item }) => (
          <StudentCard
            student={item}
            onOpen={() => navigateToRoute("/profile", item.id)}
            onWhatsApp={() => openWhatsApp(item)}
            onMenu={() => setSelectedStudent(item)}
          />
        )}

      />

      <AppMiniMenu
        visible={accountMenuVisible}
        onClose={() => setAccountMenuVisible(false)}
        role="TRAINER"
      />

      <FiltersModal
        visible={filtersVisible}
        dashboard={dashboard}
        activeFilters={activeFilters}
        sortBy={sortBy}
        onToggleFilter={toggleFilter}
        onSort={setSortBy}
        onClear={clearFilters}
        onClose={() => setFiltersVisible(false)}
      />

      <TodayIndicatorEditor
        visible={summaryEditorVisible}
        dashboard={dashboard}
        saving={saving}
        onClose={() => setSummaryEditorVisible(false)}
        onSave={saveTodayIndicators}
        onRestore={restoreTodayIndicators}
      />

      <ShortcutEditor
        visible={shortcutEditorVisible}
        dashboard={dashboard}
        saving={saving}
        onClose={() => setShortcutEditorVisible(false)}
        onSave={saveShortcuts}
        onRestore={restoreShortcuts}
      />

      <AgendaModal
        visible={agendaVisible}
        dashboard={dashboard}
        onClose={() => setAgendaVisible(false)}
        onOpenStudent={(studentId) => {
          setAgendaVisible(false);
          navigateToRoute("/profile", studentId);
        }}
      />

      <RegistrationModal
        visible={registrationVisible}
        onClose={() => setRegistrationVisible(false)}
        onProfile={() => {
          setRegistrationVisible(false);
          navigateToRoute("/profile");
        }}
        onNotifications={() => {
          setRegistrationVisible(false);
          navigateToRoute("/notifications");
        }}
      />

      <StudentActionMenu
        visible={Boolean(selectedStudent)}
        student={selectedStudent}
        onClose={() => setSelectedStudent(null)}
        onProfile={() => selectedStudent && navigateToRoute("/profile", selectedStudent.id)}
        onWhatsApp={() => selectedStudent && openWhatsApp(selectedStudent)}
        onTraining={() => navigateToRoute("/training", selectedStudent?.id)}
        onAssessment={() => navigateToRoute("/assessment-editor", selectedStudent?.id)}
        onFeedback={() => navigateToRoute("/student-feedbacks", selectedStudent?.id)}
        onEvolution={() => navigateToRoute("/exercise-performance", selectedStudent?.id)}
        onStatus={() => {
          setStatusModalStudent(selectedStudent);
          setSelectedStudent(null);
        }}
      />

      <TrainerConconiProtocolModal
        visible={conconiModalVisible}
        students={dashboard?.students}
        trainerId={session?.user.id}
        onClose={() => setConconiModalVisible(false)}
      />

      <StatusModal
        visible={Boolean(statusModalStudent)}
        student={statusModalStudent}
        saving={saving}
        onClose={() => setStatusModalStudent(null)}
        onChange={confirmStatusChange}
      />

      {/* FLOATING AI ASSISTANT BUTTON (ICON ONLY, NON-ROUND, ABOVE TABBAR) */}
      <TouchableOpacity
        style={[
          styles.floatingAiBtn,
          {
            backgroundColor: brandColor,
            borderColor: brandColor,
            bottom: layout.tabBarBottom + layout.tabBarHeight + 14,
          },
        ]}
        onPress={() => setAiModalVisible(true)}
        activeOpacity={0.84}
        accessibilityLabel="Assistente IA"
      >
        <Ionicons name="sparkles" size={22} color={theme.brand.onPrimary} />
      </TouchableOpacity>

      <PaywallModal
        visible={paywallVisible}
        onClose={() => setPaywallVisible(false)}
        userId={session.user.id}
        onSuccess={() => loadDashboard(true)}
      />

      <AIAssistantModal
        visible={aiModalVisible}
        onClose={() => setAiModalVisible(false)}
        trainerId={session.user.id}
        onStudentCreated={() => loadDashboard(true)}
      />

      <OnboardingModal role="TRAINER" />

    </View>
  );
}

function SectionHeader({ title, detail, compact }: { title: string; detail: string; compact?: boolean }) {
  const { theme } = useAppTheme();
  return (
    <View style={[styles.sectionHeader, compact && styles.sectionHeaderCompact]}>
      <Text style={[styles.sectionTitle, { color: theme.text }]}>{title}</Text>
      <Text style={[styles.sectionDetail, { color: theme.textSecondary }]}>{detail}</Text>
    </View>
  );
}

function StudentCard({
  student,
  onOpen,
  onWhatsApp,
  onMenu,
}: {
  student: TrainerHomeStudentSummary;
  onOpen: () => void;
  onWhatsApp: () => void;
  onMenu: () => void;
}) {
  const { theme, isDark } = useAppTheme();
  const { branding } = useTrainerBranding();
  const brandColor = branding.primaryColor || theme.brand.primary;
  const [expanded, setExpanded] = useState(false);

  const badges: { label: string; danger?: boolean }[] = [];
  if (student.hasPain) badges.push({ label: "Dor", danger: true });
  if (student.pendingCount > 0) badges.push({ label: `${student.pendingCount} pendência(s)`, danger: true });
  if (student.hasFeedbackPending) badges.push({ label: "Feedback" });
  if (student.hasAnamnesisPending) badges.push({ label: "Anamnese" });

  return (
    <View style={[styles.studentCard, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
      {/* Topo: Avatar, Nome, Status e Objetivo */}
      <TouchableOpacity style={styles.studentTop} onPress={onOpen} activeOpacity={0.78}>
        {student.avatar ? (
          <Image source={{ uri: student.avatar }} style={styles.studentAvatar} />
        ) : (
          <View style={[styles.studentAvatarFallback, { backgroundColor: theme.cardSecondary, borderColor: theme.cardBorder }]}>
            <Ionicons name="person-outline" size={20} color={theme.textMuted} />
          </View>
        )}
        <View style={styles.studentInfo}>
          <View style={styles.studentNameRow}>
            <Text style={[styles.studentName, { color: theme.text }]} numberOfLines={1}>{student.name}</Text>
            <View style={[styles.statusPill, { backgroundColor: theme.cardSecondary, borderColor: theme.cardBorder }]}>
              <Text style={[styles.statusPillText, { color: theme.textSecondary }]}>{student.statusLabel}</Text>
            </View>
          </View>
          <Text style={[styles.studentGoal, { color: theme.textSecondary }]} numberOfLines={1}>
            {student.objective || "Sem objetivo informado"}
          </Text>
        </View>
      </TouchableOpacity>

      {/* Linha de Tags e Botões de Ação */}
      <View style={styles.studentControlRow}>
        <View style={styles.badgesWrapper}>
          {badges.length > 0 ? (
            badges.map((badge, idx) => (
              <View
                key={idx}
                style={[styles.badgePill, badge.danger && styles.badgePillDanger]}
              >
                <Text
                  style={[styles.badgePillText, badge.danger && styles.badgePillTextDanger]}
                  numberOfLines={1}
                >
                  {badge.label}
                </Text>
              </View>
            ))
          ) : (
            <View style={[styles.badgePillNeutral, { backgroundColor: theme.cardSecondary, borderColor: theme.cardBorder }]}>
              <Text style={[styles.badgePillNeutralText, { color: theme.textSecondary }]}>Em dia</Text>
            </View>
          )}
        </View>

        <View style={styles.studentActionGroup}>
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: theme.cardSecondary, borderColor: theme.cardBorder }]}
            onPress={onWhatsApp}
            hitSlop={4}
            accessibilityLabel="WhatsApp"
          >
            <Ionicons name="logo-whatsapp" size={16} color={brandColor} />
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: theme.cardSecondary, borderColor: theme.cardBorder }]}
            onPress={onMenu}
            hitSlop={4}
            accessibilityLabel="Opções do aluno"
          >
            <Ionicons name="ellipsis-horizontal" size={16} color={theme.text} />
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.actionBtn,
              { backgroundColor: theme.cardSecondary, borderColor: theme.cardBorder },
              expanded && [styles.actionBtnActive, { backgroundColor: theme.brand?.primarySoft || brandRgba(0.15), borderColor: brandColor }],
            ]}
            onPress={() => setExpanded((prev) => !prev)}
            hitSlop={4}
            accessibilityLabel={expanded ? "Ocultar detalhes" : "Ver detalhes"}
          >
            <Ionicons
              name={expanded ? "chevron-up" : "chevron-down"}
              size={17}
              color={expanded ? brandColor : theme.textMuted}
            />
          </TouchableOpacity>
        </View>
      </View>

      {/* Seção Expandida */}
      {expanded ? (
        <View style={[styles.expandedSection, { backgroundColor: theme.cardSecondary, borderColor: theme.cardBorder }]}>
          <View style={[styles.expandedDivider, { backgroundColor: theme.divider }]} />

          {/* Grid 2x2 de métricas */}
          <View style={styles.metricGrid}>
            <View style={[styles.metricTile, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
              <View style={styles.metricTileHeader}>
                <Ionicons name="pulse-outline" size={13} color={brandColor} />
                <Text style={[styles.metricTileLabel, { color: theme.textSecondary }]}>Última atividade</Text>
              </View>
              <Text style={[styles.metricTileValue, { color: theme.text }]} numberOfLines={1}>
                {student.lastActivityLabel || "Sem registro"}
              </Text>
            </View>

            <View style={[styles.metricTile, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
              <View style={styles.metricTileHeader}>
                <Ionicons name="fitness-outline" size={13} color={brandColor} />
                <Text style={[styles.metricTileLabel, { color: theme.textSecondary }]}>Treino</Text>
              </View>
              <Text style={[styles.metricTileValue, { color: theme.text }]} numberOfLines={1}>
                {student.currentWorkoutName || "Sem treino ativo"}
              </Text>
            </View>

            <View style={[styles.metricTile, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
              <View style={styles.metricTileHeader}>
                <Ionicons name="time-outline" size={13} color={brandColor} />
                <Text style={[styles.metricTileLabel, { color: theme.textSecondary }]}>Vencimento</Text>
              </View>
              <Text style={[styles.metricTileValue, { color: theme.text }]} numberOfLines={1}>
                {student.workoutExpirationLabel || "Sem validade"}
              </Text>
            </View>

            <View style={[styles.metricTile, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
              <View style={styles.metricTileHeader}>
                <Ionicons name="clipboard-outline" size={13} color={brandColor} />
                <Text style={[styles.metricTileLabel, { color: theme.textSecondary }]}>Avaliação</Text>
              </View>
              <Text style={[styles.metricTileValue, { color: theme.text }]} numberOfLines={1}>
                {student.nextAssessmentLabel || "Não agendada"}
              </Text>
            </View>
          </View>

          {/* Próxima Ação */}
          {student.nextAction ? (
            <View style={[styles.nextActionContainer, { backgroundColor: theme.brand?.primarySoft || (isDark ? brandRgba(0.12) : brandRgba(0.06)), borderColor: theme.brand?.primaryBorder || brandRgba(0.25) }]}>
              <Ionicons name="alert-circle-outline" size={15} color={brandColor} />
              <View style={styles.nextActionTextWrap}>
                <Text style={[styles.nextActionTitle, { color: brandColor }]}>Próxima ação recomendada</Text>
                <Text style={[styles.nextActionText, { color: theme.textSecondary }]} numberOfLines={1}>
                  {student.nextAction}
                </Text>
              </View>
            </View>
          ) : undefined}

          {/* Botão Abrir Perfil */}
          <TouchableOpacity style={[styles.profileOpenButton, { backgroundColor: theme.card, borderColor: theme.cardBorder }]} onPress={onOpen} activeOpacity={0.82}>
            <Text style={[styles.profileOpenText, { color: theme.text }]}>Abrir perfil completo</Text>
            <Ionicons name="arrow-forward" size={15} color={brandColor} />
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
}

function InfoMini({
  icon,
  label,
  value,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
}) {
  const { theme } = useAppTheme();
  return (
    <View style={styles.infoMini}>
      <Ionicons name={icon} size={13} color={theme.primary} />
      <View style={styles.infoMiniText}>
        <Text style={styles.infoMiniLabel}>{label}</Text>
        <Text style={styles.infoMiniValue} numberOfLines={1}>{value}</Text>
      </View>
    </View>
  );
}

function MiniBadge({ label, danger }: { label: string; danger?: boolean }) {
  return (
    <View style={[styles.miniBadge, danger && styles.miniBadgeDanger]}>
      <Text style={[styles.miniBadgeText, danger && styles.miniBadgeTextDanger]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

function EmptyCard({ icon, title, detail }: { icon: keyof typeof Ionicons.glyphMap; title: string; detail: string }) {
  const { theme } = useAppTheme();
  return (
    <View style={[styles.emptyCard, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
      <Ionicons name={icon} size={26} color={theme.primary} />
      <Text style={[styles.emptyTitle, { color: theme.text }]}>{title}</Text>
      <Text style={[styles.emptyDetail, { color: theme.textSecondary }]}>{detail}</Text>
    </View>
  );
}

function FiltersModal({
  visible,
  dashboard,
  activeFilters,
  sortBy,
  onToggleFilter,
  onSort,
  onClear,
  onClose,
}: {
  visible: boolean;
  dashboard: TrainerHomeDashboard;
  activeFilters: TrainerHomeStudentFilter[];
  sortBy: TrainerHomeSort;
  onToggleFilter: (filter: TrainerHomeStudentFilter) => void;
  onSort: (sort: TrainerHomeSort) => void;
  onClear: () => void;
  onClose: () => void;
}) {
  const { theme } = useAppTheme();
  const filters = Object.keys(STUDENT_FILTER_LABELS) as TrainerHomeStudentFilter[];
  const sorts = Object.keys(STUDENT_SORT_LABELS) as TrainerHomeSort[];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={[styles.sheet, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
          <View style={styles.sheetHeader}>
            <Text style={[styles.sheetTitle, { color: theme.text }]}>Filtros de alunos</Text>
            <TouchableOpacity style={[styles.closeButton, { backgroundColor: theme.cardSecondary }]} onPress={onClose}>
              <Ionicons name="close" size={20} color={theme.text} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            <Text style={[styles.sheetSectionTitle, { color: theme.textSecondary }]}>Filtros combinados</Text>
            <View style={styles.chipWrap}>
              {filters.map((filter) => (
                <TouchableOpacity
                  key={filter}
                  style={[
                    styles.filterChip,
                    { backgroundColor: theme.cardSecondary, borderColor: theme.cardBorder },
                    activeFilters.includes(filter) && [styles.filterChipActive, { borderColor: theme.primary, backgroundColor: theme.brand?.primarySoft || brandRgba(0.14) }],
                  ]}
                  onPress={() => onToggleFilter(filter)}
                >
                  <Text style={[styles.filterChipText, { color: theme.text }, activeFilters.includes(filter) && [styles.filterChipTextActive, { color: theme.primary }]]}>
                    {STUDENT_FILTER_LABELS[filter]} ({dashboard.filterCounts[filter] ?? 0})
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={[styles.sheetSectionTitle, { color: theme.textSecondary }]}>Ordenacao</Text>
            <View style={styles.chipWrap}>
              {sorts.map((sort) => (
                <TouchableOpacity
                  key={sort}
                  style={[
                    styles.filterChip,
                    { backgroundColor: theme.cardSecondary, borderColor: theme.cardBorder },
                    sortBy === sort && [styles.filterChipActive, { borderColor: theme.primary, backgroundColor: theme.brand?.primarySoft || brandRgba(0.14) }],
                  ]}
                  onPress={() => onSort(sort)}
                >
                  <Text style={[styles.filterChipText, { color: theme.text }, sortBy === sort && [styles.filterChipTextActive, { color: theme.primary }]]}>
                    {STUDENT_SORT_LABELS[sort]}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </ScrollView>

          <TouchableOpacity style={[styles.outlineWideButton, { backgroundColor: theme.cardSecondary, borderColor: theme.cardBorder }]} onPress={onClear}>
            <Text style={[styles.outlineWideText, { color: theme.text }]}>Limpar filtros</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

function TodayIndicatorEditor({
  visible,
  dashboard,
  saving,
  onClose,
  onSave,
  onRestore,
}: {
  visible: boolean;
  dashboard: TrainerHomeDashboard;
  saving: boolean;
  onClose: () => void;
  onSave: (todayIndicatorIds: TrainerHomeTodayIndicatorId[]) => void;
  onRestore: () => void;
}) {
  const { theme } = useAppTheme();
  const [draft, setDraft] = useState<TrainerHomeTodayIndicatorId[]>(dashboard.preferences.todayIndicatorIds);

  useEffect(() => {
    if (visible) setDraft(dashboard.preferences.todayIndicatorIds);
  }, [dashboard.preferences.todayIndicatorIds, visible]);

  const move = (id: TrainerHomeTodayIndicatorId, direction: -1 | 1) => {
    setDraft((current) => {
      const index = current.indexOf(id);
      const nextIndex = index + direction;
      if (index < 0 || nextIndex < 0 || nextIndex >= current.length) return current;
      const next = [...current];
      const [item] = next.splice(index, 1);
      next.splice(nextIndex, 0, item);
      return next;
    });
  };

  const toggle = (id: TrainerHomeTodayIndicatorId) => {
    setDraft((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  };

  const orderedCatalog = [
    ...draft
      .map((id) => dashboard.todayCatalog.find((indicator) => indicator.id === id))
      .filter((indicator): indicator is TrainerHomeTodayIndicator => Boolean(indicator)),
    ...dashboard.todayCatalog.filter((indicator) => !draft.includes(indicator.id)),
  ];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <View style={styles.sheetTitleBlock}>
              <Text style={styles.sheetTitle}>Personalizar resumo</Text>
              <Text style={styles.sheetSubtitle}>{draft.length} indicador(es) aparecendo na home</Text>
            </View>
            <TouchableOpacity style={styles.closeButton} onPress={onClose}>
              <Ionicons name="close" size={20} color="#fff" />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            <Text style={styles.sheetSectionTitle}>Cards do Resumo do dia</Text>
            {orderedCatalog.map((indicator) => {
              const active = draft.includes(indicator.id);
              return (
                <View key={indicator.id} style={[styles.indicatorEditRow, active && [styles.indicatorEditRowActive, { borderColor: theme.primary, backgroundColor: theme.brand?.primarySoft || brandRgba(0.12) }]]}>
                  <TouchableOpacity style={styles.indicatorEditMain} onPress={() => toggle(indicator.id)} activeOpacity={0.84}>
                    <Ionicons name={active ? "checkbox" : "square-outline"} size={21} color={theme.primary} />
                    <View style={styles.indicatorEditIcon}>
                      <Ionicons name={indicator.icon as keyof typeof Ionicons.glyphMap} size={17} color={theme.primary} />
                    </View>
                    <View style={styles.indicatorEditTextBlock}>
                      <Text style={styles.indicatorEditTitle}>{indicator.label}</Text>
                      <Text style={styles.indicatorEditDetail}>{indicator.detail}</Text>
                    </View>
                    <Text style={[styles.indicatorEditValue, { color: theme.primary }]}>{indicator.value}</Text>
                  </TouchableOpacity>
                  {active ? (
                    <View style={styles.reorderButtons}>
                      <TouchableOpacity style={styles.reorderButton} onPress={() => move(indicator.id, -1)}>
                        <Ionicons name="chevron-up" size={16} color="#fff" />
                      </TouchableOpacity>
                      <TouchableOpacity style={styles.reorderButton} onPress={() => move(indicator.id, 1)}>
                        <Ionicons name="chevron-down" size={16} color="#fff" />
                      </TouchableOpacity>
                    </View>
                  ) : undefined}
                </View>
              );
            })}
          </ScrollView>

          <TouchableOpacity style={[styles.primaryWideButton, { backgroundColor: theme.primary }]} onPress={() => onSave(draft)} disabled={saving}>
            {saving ? <ActivityIndicator color={theme.brand.onPrimary} /> : <Text style={[styles.primaryWideText, { color: theme.brand.onPrimary }]}>Salvar resumo</Text>}
          </TouchableOpacity>
          <TouchableOpacity style={[styles.outlineWideButton, { borderColor: theme.primary }]} onPress={onRestore} disabled={saving}>
            <Text style={[styles.outlineWideText, { color: theme.primary }]}>Restaurar padrao</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

function ShortcutEditor({
  visible,
  dashboard,
  saving,
  onClose,
  onSave,
  onRestore,
}: {
  visible: boolean;
  dashboard: TrainerHomeDashboard;
  saving: boolean;
  onClose: () => void;
  onSave: (shortcutIds: TrainerHomeShortcutId[]) => void;
  onRestore: () => void;
}) {
  const { theme } = useAppTheme();
  const [draft, setDraft] = useState<TrainerHomeShortcutId[]>(dashboard.preferences.shortcutIds);

  useEffect(() => {
    if (visible) setDraft(dashboard.preferences.shortcutIds);
  }, [dashboard.preferences.shortcutIds, visible]);

  const move = (id: TrainerHomeShortcutId, direction: -1 | 1) => {
    setDraft((current) => {
      const index = current.indexOf(id);
      const nextIndex = index + direction;
      if (index < 0 || nextIndex < 0 || nextIndex >= current.length) return current;
      const next = [...current];
      const [item] = next.splice(index, 1);
      next.splice(nextIndex, 0, item);
      return next;
    });
  };

  const toggle = (id: TrainerHomeShortcutId) => {
    setDraft((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>Personalizar atalhos</Text>
            <TouchableOpacity style={styles.closeButton} onPress={onClose}>
              <Ionicons name="close" size={20} color="#fff" />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            <Text style={styles.sheetSectionTitle}>Ativos e disponiveis</Text>
            {dashboard.shortcutCatalog.map((shortcut) => {
              const active = draft.includes(shortcut.id);
              return (
                <View key={shortcut.id} style={styles.shortcutEditRow}>
                  <TouchableOpacity style={styles.shortcutEditMain} onPress={() => toggle(shortcut.id)}>
                    <Ionicons name={active ? "checkbox" : "square-outline"} size={21} color={theme.primary} />
                    <View style={styles.shortcutEditTextBlock}>
                      <Text style={styles.shortcutEditTitle}>{shortcut.label}</Text>
                      <Text style={styles.shortcutEditDetail}>{shortcut.detail}</Text>
                    </View>
                  </TouchableOpacity>
                  {active ? (
                    <View style={styles.reorderButtons}>
                      <TouchableOpacity style={styles.reorderButton} onPress={() => move(shortcut.id, -1)}>
                        <Ionicons name="chevron-up" size={16} color="#fff" />
                      </TouchableOpacity>
                      <TouchableOpacity style={styles.reorderButton} onPress={() => move(shortcut.id, 1)}>
                        <Ionicons name="chevron-down" size={16} color="#fff" />
                      </TouchableOpacity>
                    </View>
                  ) : undefined}
                </View>
              );
            })}
          </ScrollView>

          <TouchableOpacity style={[styles.primaryWideButton, { backgroundColor: theme.primary }]} onPress={() => onSave(draft)} disabled={saving}>
            {saving ? <ActivityIndicator color={theme.brand.onPrimary} /> : <Text style={[styles.primaryWideText, { color: theme.brand.onPrimary }]}>Salvar atalhos</Text>}
          </TouchableOpacity>
          <TouchableOpacity style={[styles.outlineWideButton, { borderColor: theme.primary }]} onPress={onRestore} disabled={saving}>
            <Text style={[styles.outlineWideText, { color: theme.primary }]}>Restaurar padrao</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

function AgendaModal({
  visible,
  dashboard,
  onClose,
  onOpenStudent,
}: {
  visible: boolean;
  dashboard: TrainerHomeDashboard;
  onClose: () => void;
  onOpenStudent: (studentId: string) => void;
}) {
  const { theme } = useAppTheme();
  const agendaItems = dashboard.students
    .filter((student) => student.nextSessionLabel === "Hoje" || student.nextAssessmentLabel === "Hoje")
    .map((student) => ({
      id: student.id,
      student,
      label: student.nextAssessmentLabel === "Hoje" ? "Avaliacao" : "Atendimento",
      detail: student.nextAssessmentLabel === "Hoje" ? "Reavaliacao prevista para hoje" : "Sessao prevista para hoje",
    }));

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>Agenda de hoje</Text>
            <TouchableOpacity style={styles.closeButton} onPress={onClose}>
              <Ionicons name="close" size={20} color="#fff" />
            </TouchableOpacity>
          </View>
          {agendaItems.length ? agendaItems.map((item) => (
            <TouchableOpacity key={item.id} style={styles.agendaRow} onPress={() => onOpenStudent(item.student.id)}>
              <View style={[styles.agendaIcon, { backgroundColor: theme.brand?.primarySoft || brandRgba(0.1) }]}>
                <Ionicons name={item.label === "Avaliacao" ? "clipboard-outline" : "fitness-outline"} size={18} color={theme.primary} />
              </View>
              <View style={styles.agendaTextBlock}>
                <Text style={styles.agendaTitle}>{item.student.name}</Text>
                <Text style={styles.agendaDetail}>{item.label} • {item.detail}</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color="#666" />
            </TouchableOpacity>
          )) : (
            <EmptyCard icon="calendar-outline" title="Sem agenda hoje" detail="Nao ha atendimento ou avaliacao marcada para hoje nos registros atuais." />
          )}
        </View>
      </View>
    </Modal>
  );
}

function RegistrationModal({
  visible,
  onClose,
  onProfile,
  onNotifications,
}: {
  visible: boolean;
  onClose: () => void;
  onProfile: () => void;
  onNotifications: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>Cadastro e convites</Text>
            <TouchableOpacity style={styles.closeButton} onPress={onClose}>
              <Ionicons name="close" size={20} color="#fff" />
            </TouchableOpacity>
          </View>
          <ActionRow icon="person-outline" title="Abrir cadastro do aluno" detail="Editar dados cadastrais e acesso" onPress={onProfile} />
          <ActionRow icon="document-text-outline" title="Convites de anamnese" detail="Gerar, reenviar ou revogar pelo perfil" onPress={onProfile} />
          <ActionRow icon="notifications-outline" title="Pendencias de convite" detail="Ver notificacoes relacionadas" onPress={onNotifications} />
        </View>
      </View>
    </Modal>
  );
}

function StudentActionMenu({
  visible,
  student,
  onClose,
  onProfile,
  onWhatsApp,
  onTraining,
  onAssessment,
  onFeedback,
  onEvolution,
  onStatus,
}: {
  visible: boolean;
  student: TrainerHomeStudentSummary | null;
  onClose: () => void;
  onProfile: () => void;
  onWhatsApp: () => void;
  onTraining: () => void;
  onAssessment: () => void;
  onFeedback: () => void;
  onEvolution: () => void;
  onStatus: () => void;
}) {
  if (!student) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>{student.name}</Text>
            <TouchableOpacity style={styles.closeButton} onPress={onClose}>
              <Ionicons name="close" size={20} color="#fff" />
            </TouchableOpacity>
          </View>
          <ActionRow icon="person-outline" title="Abrir perfil" detail="Dados, anamnese e historico" onPress={onProfile} />
          <ActionRow icon="logo-whatsapp" title="WhatsApp" detail="Validar numero e iniciar conversa" onPress={onWhatsApp} />
          <ActionRow icon="fitness-outline" title="Treino" detail="Criar ou revisar sessao atual" onPress={onTraining} />
          <ActionRow icon="clipboard-outline" title="Criar avaliacao" detail="Abrir editor de avaliacao" onPress={onAssessment} />
          <ActionRow icon="chatbubbles-outline" title="Feedbacks" detail="Abrir devolutivas do aluno" onPress={onFeedback} />
          <ActionRow icon="analytics-outline" title="Evolucao" detail="Desempenho por exercicio" onPress={onEvolution} />
          <ActionRow icon="swap-horizontal-outline" title="Alterar status" detail="Requer confirmacao" onPress={onStatus} />
        </View>
      </View>
    </Modal>
  );
}

function StatusModal({
  visible,
  student,
  saving,
  onClose,
  onChange,
}: {
  visible: boolean;
  student: TrainerHomeStudentSummary | null;
  saving: boolean;
  onClose: () => void;
  onChange: (student: TrainerHomeStudentSummary, status: StudentStatus) => void;
}) {
  const { theme } = useAppTheme();
  if (!student) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={[styles.sheet, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
          <View style={styles.sheetHeader}>
            <Text style={[styles.sheetTitle, { color: theme.text }]}>Status do aluno</Text>
            <TouchableOpacity style={[styles.closeButton, { backgroundColor: theme.cardSecondary }]} onPress={onClose}>
              <Ionicons name="close" size={20} color={theme.text} />
            </TouchableOpacity>
          </View>
          <Text style={[styles.statusHelp, { color: theme.textSecondary }]}>A mudanca preserva historico e atualiza os filtros da central.</Text>
          {STUDENT_STATUS_OPTIONS.map((option) => (
            <TouchableOpacity
              key={option.value}
              style={[
                styles.statusOption,
                { backgroundColor: theme.cardSecondary, borderColor: theme.cardBorder },
                student.status === option.value && [styles.statusOptionActive, { borderColor: theme.primary, backgroundColor: theme.brand?.primarySoft || brandRgba(0.14) }],
              ]}
              onPress={() => onChange(student, option.value)}
              disabled={saving}
            >
              <Ionicons name={student.status === option.value ? "radio-button-on" : "radio-button-off"} size={19} color={theme.primary} />
              <Text style={[styles.statusOptionText, { color: theme.text }]}>{option.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    </Modal>
  );
}

function AccountMenu({
  visible,
  onClose,
  onProfile,
  onNotifications,
  onLogout,
}: {
  visible: boolean;
  onClose: () => void;
  onProfile: () => void;
  onNotifications: () => void;
  onLogout: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>Conta</Text>
            <TouchableOpacity style={styles.closeButton} onPress={onClose}>
              <Ionicons name="close" size={20} color="#fff" />
            </TouchableOpacity>
          </View>
          <ActionRow icon="person-circle-outline" title="Perfil do treinador" detail="Dados profissionais e conta" onPress={onProfile} />
          <ActionRow icon="notifications-outline" title="Notificacoes" detail="Alertas e atualizacoes" onPress={onNotifications} />
          <ActionRow
            icon="log-out-outline"
            title="Sair"
            detail="Encerrar sessao neste aparelho"
            danger
            onPress={onLogout}
          />
        </View>
      </View>
    </Modal>
  );
}

function ActionRow({
  icon,
  title,
  detail,
  danger,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  detail: string;
  danger?: boolean;
  onPress: () => void;
}) {
  const { theme } = useAppTheme();
  return (
    <TouchableOpacity style={styles.actionRow} onPress={onPress}>
      <View style={[styles.actionIcon, { backgroundColor: theme.brand?.primarySoft || brandRgba(0.1) }, danger && styles.actionIconDanger]}>
        <Ionicons name={icon} size={18} color={danger ? "#ff4444" : theme.primary} />
      </View>
      <View style={styles.actionTextBlock}>
        <Text style={[styles.actionTitle, danger && styles.actionTitleDanger]}>{title}</Text>
        <Text style={styles.actionDetail}>{detail}</Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color="#666" />
    </TouchableOpacity>
  );
}

function HomeLoading() {
  const { theme } = useAppTheme();
  return (
    <View style={styles.centerState}>
      <ActivityIndicator color={theme.primary} />
      <Text style={styles.centerText}>Carregando central do treinador...</Text>
    </View>
  );
}


function normalizeSearch(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}



const styles = createThemedStyleSheet({
  container: {
    flex: 1,
    backgroundColor: "#0f0f0fff",
  },
  list: {
    flex: 1,
    backgroundColor: "#0f0f0fff",
  },
  listContent: {
    width: "100%",
    alignSelf: "center",
  },
  centerState: {
    flex: 1,
    backgroundColor: "#0f0f0fff",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  centerTitle: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "900",
    marginTop: 12,
  },
  centerText: {
    color: "#999",
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
    marginTop: 8,
  },
  primaryButton: {
    backgroundColor: "#D90000",
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginTop: 18,
  },
  primaryButtonText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "900",
  },
  header: {
    backgroundColor: "#D90000",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    padding: 14,
    marginBottom: 14,
  },
  headerCompact: {
    padding: 12,
    borderRadius: 15,
  },
  headerTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  headerTopCompact: {
    gap: 8,
  },
  trainerBlock: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minWidth: 0,
  },
  trainerBlockCompact: {
    gap: 9,
  },
  trainerAvatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 2,
    borderColor: "#fff",
  },
  trainerAvatarCompact: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },
  trainerTextBlock: {
    flex: 1,
    minWidth: 0,
  },
  trainerName: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "900",
    lineHeight: 25,
  },
  trainerNameCompact: {
    fontSize: 18,
    lineHeight: 22,
  },
  trainerMeta: {
    color: "rgba(255,255,255,0.82)",
    fontSize: 12,
    fontWeight: "900",
    marginTop: 2,
  },
  trainerMetaCompact: {
    fontSize: 11,
  },
  headerActions: {
    flexDirection: "row",
    gap: 8,
  },
  headerActionsCompact: {
    gap: 6,
  },
  headerIconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(0,0,0,0.18)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  headerIconButtonCompact: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  notificationBadge: {
    position: "absolute",
    top: -5,
    right: -5,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#0f0f0fff",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  notificationBadgeText: {
    color: "#fff",
    fontSize: 10,
    fontWeight: "900",
  },
  partialError: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(217, 0, 0, 0.1)",
    borderWidth: 1,
    borderColor: "rgba(217, 0, 0, 0.25)",
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  partialErrorText: {
    color: "#ddd",
    fontSize: 12,
    lineHeight: 17,
    flex: 1,
    fontWeight: "700",
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginTop: 8,
    marginBottom: 10,
  },
  sectionHeaderCompact: {
    marginTop: 0,
    marginBottom: 0,
    flex: 1,
  },
  sectionTitle: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "900",
  },
  sectionDetail: {
    color: "#666",
    fontSize: 12,
    fontWeight: "800",
  },
  summaryPanel: {
    backgroundColor: "#151515",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#292929",
    padding: 14,
    marginTop: 8,
    marginBottom: 14,
  },
  summaryHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 12,
  },
  summaryTitleBlock: {
    flex: 1,
  },
  summaryTitle: {
    color: "#fff",
    fontSize: 22,
    fontWeight: "900",
    lineHeight: 27,
  },
  summaryTitleCompact: {
    fontSize: 20,
    lineHeight: 25,
  },
  summaryConfigButton: {
    minHeight: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#2A2A30",
    backgroundColor: "#1C1C20",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingHorizontal: 12,
  },
  summaryConfigButtonCompact: {
    width: 32,
    height: 32,
    paddingHorizontal: 0,
  },
  summaryConfigText: {
    color: "#D4D4D8",
    fontSize: 12,
    fontWeight: "600",
  },
  summaryGrid: {
    flexDirection: "column",
    gap: 10,
  },
  summaryGridRow: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 10,
  },
  summaryGridCard: {
    flex: 1,
    minWidth: 0,
  },
  summaryGridSpacer: {
    flex: 1,
    minWidth: 0,
  },
  summaryEmpty: {
    minHeight: 132,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#242428",
    backgroundColor: "#141416",
    alignItems: "center",
    justifyContent: "center",
    padding: 18,
  },
  summaryEmptyTitle: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "800",
    marginTop: 8,
  },
  summaryEmptyText: {
    color: "#888",
    fontSize: 12,
    fontWeight: "600",
    lineHeight: 17,
    textAlign: "center",
    marginTop: 4,
  },
  todayCard: {
    minHeight: 114,
    backgroundColor: "#161618",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#242428",
    padding: 14,
    justifyContent: "space-between",
  },
  todayCardCompact: {
    minHeight: 104,
    padding: 12,
  },
  todayCardActive: {
    borderColor: "#2E2E34",
  },
  todayCardFirst: {
    borderColor: "#242428",
  },
  todayTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  todayIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(255, 255, 255, 0.05)",
    alignItems: "center",
    justifyContent: "center",
  },
  todayIconActive: {
    backgroundColor: "rgba(217, 0, 0, 0.12)",
  },
  todayIconFirst: {
    backgroundColor: "rgba(255, 255, 255, 0.05)",
  },
  todayArrowBox: {
    width: 20,
    height: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  todayContentBlock: {
    marginTop: 8,
  },
  todayValue: {
    color: "#FFFFFF",
    fontSize: 26,
    fontWeight: "800",
    lineHeight: 30,
    letterSpacing: -0.4,
  },
  todayValueFirst: {
    color: "#FFFFFF",
  },
  todayLabel: {
    color: "#A1A1AA",
    fontSize: 12.5,
    fontWeight: "500",
    lineHeight: 16,
    marginTop: 2,
  },
  todayLabelFirst: {
    color: "#A1A1AA",
  },
  pendingSection: {
    backgroundColor: "#141414",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#262626",
    padding: 12,
    marginTop: 8,
    marginBottom: 14,
  },
  pendingSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  pendingSectionTitleRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    minWidth: 0,
  },
  pendingSectionIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(217, 0, 0, 0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  pendingSectionTitleBlock: {
    flex: 1,
    minWidth: 0,
  },
  pendingSectionTitle: {
    color: "#fff",
    fontSize: 17,
    fontWeight: "800",
    lineHeight: 21,
  },
  pendingSectionSubtitle: {
    color: "#71717A",
    fontSize: 11.5,
    fontWeight: "600",
    marginTop: 2,
  },
  pendingCountBadge: {
    minWidth: 48,
    borderRadius: 12,
    backgroundColor: "#18181B",
    borderWidth: 1,
    borderColor: "#26262B",
    paddingHorizontal: 8,
    paddingVertical: 5,
    alignItems: "center",
  },
  pendingCountValue: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "800",
    lineHeight: 17,
  },
  pendingCountLabel: {
    color: "#71717A",
    fontSize: 9,
    fontWeight: "700",
    marginTop: 1,
  },
  pendingUrgentStrip: {
    minHeight: 32,
    borderRadius: 10,
    backgroundColor: "rgba(217, 0, 0, 0.08)",
    borderWidth: 1,
    borderColor: "rgba(217, 0, 0, 0.2)",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    marginTop: 10,
  },
  pendingUrgentText: {
    color: "#FF6B6B",
    fontSize: 11,
    fontWeight: "700",
  },
  pendingList: {
    marginTop: 10,
    gap: 8,
  },
  pendingCard: {
    backgroundColor: "#161618",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#242428",
    padding: 12,
  },
  pendingCardViewed: {
    opacity: 0.65,
  },
  pendingCardLast: {
    borderBottomWidth: 1,
  },
  pendingMain: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  pendingAvatarWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#1E1E22",
    borderWidth: 1,
    borderColor: "#2C2C32",
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
    overflow: "visible",
  },
  pendingAvatar: {
    width: "100%",
    height: "100%",
    borderRadius: 18,
  },
  pendingAvatarText: {
    color: "#fff",
    fontSize: 12.5,
    fontWeight: "700",
  },
  pendingPriorityDot: {
    position: "absolute",
    right: -1,
    bottom: -1,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: "#161618",
    backgroundColor: "#D90000",
  },
  priorityCritical: {
    backgroundColor: "#FF4D4D",
  },
  priorityExpired: {
    backgroundColor: "#FF4D4D",
  },
  prioritySoon: {
    backgroundColor: "#D90000",
  },
  priorityRecent: {
    backgroundColor: "#D90000",
  },
  priorityAdmin: {
    backgroundColor: "#71717A",
  },
  priorityChipDefault: {
    backgroundColor: "rgba(217, 0, 0, 0.12)",
  },
  priorityChipDanger: {
    backgroundColor: "rgba(217, 0, 0, 0.15)",
  },
  priorityChipNeutral: {
    backgroundColor: "rgba(255, 255, 255, 0.08)",
  },
  priorityTextDefault: {
    color: "#FF4D4D",
  },
  priorityTextDanger: {
    color: "#FF4D4D",
  },
  priorityTextNeutral: {
    color: "#D4D4D8",
  },
  pendingTextBlock: {
    flex: 1,
    minWidth: 0,
  },
  pendingTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  pendingStudent: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "700",
    flex: 1,
  },
  pendingPriorityPill: {
    maxWidth: "46%",
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  pendingPriorityText: {
    fontSize: 9,
    fontWeight: "700",
  },
  pendingTitle: {
    color: "#fff",
    fontSize: 13.5,
    fontWeight: "700",
    lineHeight: 18,
    marginTop: 2,
  },
  pendingMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 4,
  },
  pendingDetail: {
    color: "#71717A",
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "500",
    flex: 1,
  },
  pendingActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginLeft: 46,
    marginTop: 8,
  },
  pendingActionButton: {
    minHeight: 28,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#2A2A30",
    backgroundColor: "#1E1E22",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingHorizontal: 10,
  },
  pendingActionButtonPrimary: {
    borderColor: "#D90000",
    backgroundColor: "#D90000",
  },
  pendingActionButtonText: {
    color: "#D4D4D8",
    fontSize: 11,
    fontWeight: "600",
  },
  pendingActionButtonTextPrimary: {
    color: "#fff",
    fontSize: 11,
    fontWeight: "700",
  },
  pendingEmptyState: {
    minHeight: 118,
    borderRadius: 14,
    backgroundColor: "#141416",
    borderWidth: 1,
    borderColor: "#242428",
    alignItems: "center",
    justifyContent: "center",
    padding: 18,
    marginTop: 12,
  },
  pendingEmptyTitle: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "800",
    marginTop: 8,
  },
  pendingEmptyText: {
    color: "#71717A",
    fontSize: 12,
    lineHeight: 17,
    fontWeight: "500",
    textAlign: "center",
    marginTop: 4,
  },
  pendingMoreRow: {
    minHeight: 36,
    borderRadius: 10,
    backgroundColor: "#161618",
    borderWidth: 1,
    borderColor: "#242428",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 12,
    marginTop: 10,
  },
  pendingMoreText: {
    color: "#D4D4D8",
    fontSize: 12,
    fontWeight: "600",
  },
  quickHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginTop: 8,
    marginBottom: 10,
  },
  textButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  textButtonLabel: {
    color: "#D90000",
    fontSize: 12,
    fontWeight: "900",
  },
  shortcutGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 12,
  },
  shortcutCard: {
    width: "48.5%",
    minHeight: 116,
    backgroundColor: "#1c1c1c",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#2a2a2a",
    padding: 13,
  },
  shortcutIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: "rgba(217, 0, 0, 0.1)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
    position: "relative",
  },
  shortcutBadge: {
    position: "absolute",
    top: -6,
    right: -6,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: "#D90000",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  shortcutBadgeText: {
    color: "#fff",
    fontSize: 10,
    fontWeight: "900",
  },
  shortcutTitle: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "900",
    lineHeight: 18,
  },
  shortcutDetail: {
    color: "#888",
    fontSize: 11,
    lineHeight: 15,
    marginTop: 4,
    fontWeight: "700",
  },
  searchBox: {
    minHeight: 48,
    borderRadius: 13,
    backgroundColor: "#1c1c1c",
    borderWidth: 1,
    borderColor: "#2a2a2a",
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    paddingHorizontal: 12,
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    color: "#fff",
    fontSize: 14,
    fontWeight: "700",
  },
  filterBar: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 12,
  },
  filterButton: {
    flex: 1,
    minHeight: 42,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#333",
    backgroundColor: "#1c1c1c",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  filterButtonText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "900",
  },
  studentCard: {
    backgroundColor: "#161616",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#282828",
    padding: 13,
    marginBottom: 10,
  },
  studentTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  studentAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: "#2e2e2e",
    backgroundColor: "#222",
  },
  studentAvatarFallback: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: "#2e2e2e",
    backgroundColor: "#222",
    alignItems: "center",
    justifyContent: "center",
  },
  studentInfo: {
    flex: 1,
    minWidth: 0,
  },
  studentNameRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  studentName: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "800",
    flex: 1,
  },
  statusPill: {
    borderRadius: 6,
    backgroundColor: "rgba(217, 0, 0, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(217, 0, 0, 0.28)",
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  statusPillText: {
    color: "#D90000",
    fontSize: 10,
    fontWeight: "800",
  },
  studentGoal: {
    color: "#888888",
    fontSize: 12,
    lineHeight: 16,
    marginTop: 2,
    fontWeight: "600",
  },
  studentControlRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginTop: 12,
  },
  badgesWrapper: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    flex: 1,
    alignItems: "center",
  },
  badgePill: {
    borderRadius: 6,
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    borderWidth: 1,
    borderColor: "#2e2e2e",
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgePillDanger: {
    backgroundColor: "rgba(217, 0, 0, 0.14)",
    borderColor: "rgba(217, 0, 0, 0.35)",
  },
  badgePillText: {
    color: "#b0b0b0",
    fontSize: 10,
    fontWeight: "700",
  },
  badgePillTextDanger: {
    color: "#ff4d4d",
  },
  badgePillNeutral: {
    borderRadius: 6,
    backgroundColor: "rgba(255, 255, 255, 0.04)",
    borderWidth: 1,
    borderColor: "#262626",
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgePillNeutralText: {
    color: "#777",
    fontSize: 10,
    fontWeight: "700",
  },
  studentActionGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  actionBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: "#202020",
    borderWidth: 1,
    borderColor: "#2d2d2d",
    alignItems: "center",
    justifyContent: "center",
  },
  actionBtnActive: {
    backgroundColor: "rgba(217, 0, 0, 0.15)",
    borderColor: "#D90000",
  },
  expandedSection: {
    marginTop: 10,
  },
  expandedDivider: {
    height: 1,
    backgroundColor: "#222222",
    marginBottom: 12,
  },
  metricGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 8,
  },
  metricTile: {
    width: "48.5%",
    backgroundColor: "#1c1c1c",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#2a2a2a",
    padding: 10,
  },
  metricTileHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 4,
  },
  metricTileLabel: {
    color: "#777777",
    fontSize: 10,
    fontWeight: "700",
    flex: 1,
  },
  metricTileValue: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "800",
  },
  nextActionContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#1c1c1c",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#2a2a2a",
    padding: 10,
    marginTop: 8,
  },
  nextActionTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  nextActionTitle: {
    color: "#777777",
    fontSize: 10,
    fontWeight: "700",
  },
  nextActionText: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "800",
    marginTop: 2,
  },
  profileOpenButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "#202020",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#2e2e2e",
    paddingVertical: 10,
    marginTop: 10,
  },
  profileOpenText: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "800",
  },
  nextActionRow: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#2a2a2a",
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  nextActionLabel: {
    color: "#7f7f7f",
    fontSize: 9,
    fontWeight: "900",
    textTransform: "uppercase",
  },
  nextAction: {
    flex: 1,
    color: "#d8d8d8",
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "800",
  },
  loadMoreButton: {
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#D90000",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  loadMoreText: {
    color: "#D90000",
    fontSize: 13,
    fontWeight: "900",
  },
  emptyCard: {
    backgroundColor: "#1c1c1c",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#2a2a2a",
    alignItems: "center",
    padding: 18,
    marginBottom: 12,
  },
  emptyTitle: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "900",
    marginTop: 8,
  },
  emptyDetail: {
    color: "#999",
    fontSize: 12,
    textAlign: "center",
    lineHeight: 17,
    marginTop: 4,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.72)",
    justifyContent: "flex-end",
    padding: 20,
  },
  sheet: {
    maxHeight: "88%",
    backgroundColor: "#1c1c1c",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#2a2a2a",
    padding: 16,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 12,
  },
  sheetTitleBlock: {
    flex: 1,
  },
  sheetTitle: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "900",
    flex: 1,
  },
  sheetSubtitle: {
    color: "#888",
    fontSize: 12,
    fontWeight: "800",
    marginTop: 3,
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: "#242424",
    alignItems: "center",
    justifyContent: "center",
  },
  sheetSectionTitle: {
    color: "#888",
    fontSize: 12,
    fontWeight: "900",
    marginTop: 10,
    marginBottom: 8,
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  filterChip: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#333",
    backgroundColor: "#242424",
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  filterChipActive: {
    borderColor: "#D90000",
    backgroundColor: "rgba(217, 0, 0, 0.14)",
  },
  filterChipText: {
    color: "#aaa",
    fontSize: 12,
    fontWeight: "900",
  },
  filterChipTextActive: {
    color: "#D90000",
  },
  outlineWideButton: {
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#D90000",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 12,
  },
  outlineWideText: {
    color: "#D90000",
    fontSize: 14,
    fontWeight: "900",
  },
  primaryWideButton: {
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: "#D90000",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 12,
  },
  primaryWideText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "900",
  },
  indicatorEditRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    borderRadius: 13,
    backgroundColor: "#242424",
    borderWidth: 1,
    borderColor: "#333",
    padding: 10,
    marginBottom: 8,
  },
  indicatorEditRowActive: {
    borderColor: "rgba(217, 0, 0, 0.42)",
    backgroundColor: "rgba(217, 0, 0, 0.08)",
  },
  indicatorEditMain: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  indicatorEditIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: "rgba(217, 0, 0, 0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  indicatorEditTextBlock: {
    flex: 1,
  },
  indicatorEditTitle: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "900",
  },
  indicatorEditDetail: {
    color: "#888",
    fontSize: 11,
    fontWeight: "700",
    marginTop: 2,
  },
  indicatorEditValue: {
    minWidth: 28,
    color: "#D90000",
    fontSize: 17,
    fontWeight: "900",
    textAlign: "right",
  },
  shortcutEditRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    borderRadius: 12,
    backgroundColor: "#242424",
    borderWidth: 1,
    borderColor: "#333",
    padding: 10,
    marginBottom: 8,
  },
  shortcutEditMain: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  shortcutEditTextBlock: {
    flex: 1,
  },
  shortcutEditTitle: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "900",
  },
  shortcutEditDetail: {
    color: "#888",
    fontSize: 11,
    fontWeight: "700",
    marginTop: 2,
  },
  reorderButtons: {
    flexDirection: "row",
    gap: 6,
  },
  reorderButton: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: "#1c1c1c",
    alignItems: "center",
    justifyContent: "center",
  },
  agendaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#242424",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#333",
    padding: 12,
    marginBottom: 8,
  },
  agendaIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: "rgba(217, 0, 0, 0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  agendaTextBlock: {
    flex: 1,
  },
  agendaTitle: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "900",
  },
  agendaDetail: {
    color: "#999",
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
  actionRow: {
    minHeight: 58,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 12,
    backgroundColor: "#242424",
    borderWidth: 1,
    borderColor: "#333",
    padding: 10,
    marginBottom: 8,
  },
  actionIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: "rgba(217, 0, 0, 0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  actionIconDanger: {
    backgroundColor: "rgba(255, 68, 68, 0.1)",
  },
  actionTextBlock: {
    flex: 1,
  },
  actionTitle: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "900",
  },
  actionTitleDanger: {
    color: "#ff4444",
  },
  actionDetail: {
    color: "#888",
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
  statusHelp: {
    color: "#999",
    fontSize: 12,
    lineHeight: 17,
    marginBottom: 10,
  },
  statusOption: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 12,
    backgroundColor: "#242424",
    borderWidth: 1,
    borderColor: "#333",
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  statusOptionActive: {
    borderColor: "#D90000",
    backgroundColor: "rgba(217, 0, 0, 0.14)",
  },
  statusOptionText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "900",
  },
  planPill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  planPillPro: {
    backgroundColor: "#D90000",
  },
  planPillFree: {
    backgroundColor: "#1C1414",
    borderWidth: 1,
    borderColor: "#4A1818",
  },
  planPillText: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  planPillTextPro: {
    color: "#FFFFFF",
  },
  planPillTextFree: {
    color: "#FF9999",
  },
  floatingAiBtn: {
    position: "absolute",
    right: 18,
    bottom: 110,
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#D90000",
    borderWidth: 1,
    borderColor: "#FF2B2B",
    zIndex: 9999,
  },

  /* Conconi Hero Banner */
  conconiHeroBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#141414",
    borderWidth: 1,
    borderColor: "#262626",
    borderRadius: 16,
    padding: 14,
    gap: 12,
    marginTop: 10,
    marginBottom: 4,
  },
  conconiHeroIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: "rgba(217, 0, 0, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(217, 0, 0, 0.25)",
    alignItems: "center",
    justifyContent: "center",
  },
  conconiHeroTextBox: {
    flex: 1,
  },
  conconiHeroTitle: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "900",
    letterSpacing: -0.2,
  },
  conconiHeroSubtitle: {
    color: "#888888",
    fontSize: 12,
    lineHeight: 16,
    marginTop: 2,
  },
  conconiHeroArrowBox: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: "#1a1a1a",
    borderWidth: 1,
    borderColor: "#2a2a2a",
    alignItems: "center",
    justifyContent: "center",
  },
  infoMini: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  infoMiniText: {
    flexShrink: 1,
  },
  infoMiniLabel: {
    color: "#666666",
    fontSize: 9,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  infoMiniValue: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  miniBadge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: "#1c1c1c",
  },
  miniBadgeDanger: {
    backgroundColor: "rgba(217, 0, 0, 0.16)",
  },
  miniBadgeText: {
    color: "#999999",
    fontSize: 10,
    fontWeight: "800",
  },
  miniBadgeTextDanger: {
    color: "#ff4d4d",
  },
  primaryQuickActionsBlock: {
    marginBottom: 10,
  },
  primaryActionsGrid: {
    flexDirection: "column",
    gap: 10,
    marginBottom: 12,
  },
  primaryActionsRow: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 10,
  },
  primaryActionCard: {
    flex: 1,
    minWidth: 0,
    minHeight: 92,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    justifyContent: "space-between",
  },
  primaryActionTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  primaryActionIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: "rgba(217, 0, 0, 0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  primaryActionContentBlock: {
    marginTop: 4,
  },
  primaryActionTitle: {
    fontSize: 13.5,
    fontWeight: "700",
    lineHeight: 17,
  },
  primaryActionDetail: {
    fontSize: 11,
    fontWeight: "500",
    lineHeight: 15,
    marginTop: 2,
  },
  attentionBlock: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 13,
    marginBottom: 14,
  },
  attentionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  attentionHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  attentionTitle: {
    fontSize: 14.5,
    fontWeight: "800",
  },
  attentionBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    borderWidth: 1,
  },
  attentionBadgeText: {
    color: "#D90000",
    fontSize: 11,
    fontWeight: "800",
  },
  attentionScroll: {
    gap: 8,
  },
  attentionItemCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    minWidth: 180,
  },
  attentionItemRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  attentionItemName: {
    fontSize: 13,
    fontWeight: "700",
  },
  attentionItemReason: {
    fontSize: 11,
    fontWeight: "600",
    marginTop: 2,
  },
});
