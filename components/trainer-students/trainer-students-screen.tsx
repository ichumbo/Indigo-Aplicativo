import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { PaywallModal } from "@/components/PaywallModal";
import { HomeReveal } from "@/components/home-motion";
import { useResponsiveLayout } from "@/constants/responsive";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useTrainerBranding } from "@/hooks/use-trainer-branding";
import { createStudentUserByTrainer, isValidEmail } from "@/services/auth-store";
import {
  createStudentProfile,
  formatDateInput,
  formatPhoneInput,
  getWhatsAppUrl,
} from "@/services/student-profile-store";
import { validateStudentAdditionAllowed } from "@/services/subscription-service";
import {
  STUDENT_FILTER_LABELS,
  TrainerHomeDashboard,
  TrainerHomeSort,
  TrainerHomeStudentFilter,
  TrainerHomeStudentSummary,
  getTrainerHomeDashboard,
  sortTrainerHomeStudents,
  studentMatchesHomeFilter,
} from "@/services/trainer-home-store";
import { shareStudentWorkoutAsPdf } from "@/services/workout-pdf-service";

import { CustomFilterModal } from "./custom-filter-modal";
import { StudentActionSheet, StudentCard } from "./student-card";
import {
  EMPTY_NEW_STUDENT_DRAFT,
  NewStudentDraft,
  NewStudentModal,
  StudentCreatedCredentialsModal,
  formatCpfInput,
} from "./student-forms";
import { TourTarget } from "@/components/onboarding/tour-target";
import { useTourScroller } from "@/components/onboarding/onboarding-store";

const SORT_OPTIONS: { key: TrainerHomeSort; label: string }[] = [
  { key: "priority", label: "Prioridade" },
  { key: "name", label: "Nome" },
  { key: "last-activity", label: "Última atividade" },
];

type CustomFilter = { id: string; label: string; query: string };

const FILTER_OPTIONS: TrainerHomeStudentFilter[] = [
  "all",
  "active",
  "inactive",
  "pending",
  "absent-recently",
  "workout-expiring",
  "without-workout",
  "feedback-pending",
  "pain",
];

function normalizeSearch(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

function matchesCustom(student: TrainerHomeStudentSummary, filter: CustomFilter) {
  return (
    student.searchText.includes(filter.query) ||
    (student.objective ? student.objective.toLowerCase().includes(filter.query) : false) ||
    student.name.toLowerCase().includes(filter.query)
  );
}

/**
 * Aba "Alunos" do personal: busca, filtros (inclusive personalizados), lista,
 * "Novo aluno" e link de cadastro. Antes vivia dentro do Perfil do personal.
 */
export function TrainerStudentsScreen({ trainerId, name, email }: { trainerId: string; name: string; email: string }) {
  const tourScrollRef = useTourScroller("students");
  const router = useRouter();
  const layout = useResponsiveLayout();
  const { theme, isDark } = useAppTheme();
  const { branding, primaryColor } = useTrainerBranding(trainerId);
  const brandColor = primaryColor || theme.brand.primary;

  const [dashboard, setDashboard] = useState<TrainerHomeDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<string>("all");
  const [customFilters, setCustomFilters] = useState<CustomFilter[]>([]);
  const [customFilterModalVisible, setCustomFilterModalVisible] = useState(false);
  const [newFilterLabel, setNewFilterLabel] = useState("");
  const [newFilterQuery, setNewFilterQuery] = useState("");
  const [newStudentModalVisible, setNewStudentModalVisible] = useState(false);
  const [newStudentDraft, setNewStudentDraft] = useState<NewStudentDraft>(EMPTY_NEW_STUDENT_DRAFT);
  const [creatingStudent, setCreatingStudent] = useState(false);
  const [newStudentError, setNewStudentError] = useState("");
  const [createdCredentials, setCreatedCredentials] = useState<{
    name: string;
    email: string;
    password: string;
    whatsapp?: string;
    studentId: string;
  } | null>(null);
  const [paywallVisible, setPaywallVisible] = useState(false);
  const [sortBy, setSortBy] = useState<TrainerHomeSort>("priority");
  const [actionStudent, setActionStudent] = useState<TrainerHomeStudentSummary | null>(null);

  const loadDashboard = useCallback(
    async (asRefresh = false) => {
      if (asRefresh) setRefreshing(true);
      setError("");
      try {
        const next = await getTrainerHomeDashboard(trainerId);
        setDashboard((prev) => {
          if (!prev) setActiveFilter(next.preferences.savedStudentFilter ?? "all");
          return next;
        });
      } catch {
        setError("Não foi possível carregar os alunos.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [trainerId],
  );

  useFocusEffect(
    useCallback(() => {
      void loadDashboard();
    }, [loadDashboard]),
  );

  useEffect(() => {
    void AsyncStorage.getItem(`@dragoncorp/custom-filters/${trainerId}`).then((res) => {
      if (!res) return;
      try {
        setCustomFilters(JSON.parse(res));
      } catch {}
    });
  }, [trainerId]);

  const persistCustomFilters = (next: CustomFilter[]) => {
    setCustomFilters(next);
    void AsyncStorage.setItem(`@dragoncorp/custom-filters/${trainerId}`, JSON.stringify(next));
  };

  const handleSaveCustomFilter = () => {
    const label = newFilterLabel.trim();
    if (!label) return;
    const filter = { id: `custom_${Date.now()}`, label, query: (newFilterQuery.trim() || label).toLowerCase() };
    persistCustomFilters([...customFilters, filter]);
    setActiveFilter(filter.id);
    setNewFilterLabel("");
    setNewFilterQuery("");
    setCustomFilterModalVisible(false);
  };

  const handleDeleteCustomFilter = (filterId: string) => {
    persistCustomFilters(customFilters.filter((f) => f.id !== filterId));
    if (activeFilter === filterId) setActiveFilter("all");
  };

  const totalStudents = dashboard?.students.length ?? 0;

  const filteredStudents = useMemo(() => {
    if (!dashboard) return [];
    const search = normalizeSearch(query);
    const custom = customFilters.find((f) => f.id === activeFilter);
    const filtered = dashboard.students.filter((student) => {
      const matchesFilter = custom
        ? matchesCustom(student, custom)
        : studentMatchesHomeFilter(student, activeFilter as TrainerHomeStudentFilter);
      return matchesFilter && (!search || student.searchText.includes(search));
    });
    return sortTrainerHomeStudents(filtered, sortBy);
  }, [activeFilter, customFilters, dashboard, query, sortBy]);

  const openStudent = (studentId: string) => {
    router.push({ pathname: "/profile" as never, params: { studentId } });
  };

  const openStudentWhatsApp = async (student: TrainerHomeStudentSummary) => {
    const url = getWhatsAppUrl(student.whatsapp ?? student.phone);
    if (!url) {
      Alert.alert("WhatsApp inválido", "Revise o número do aluno antes de iniciar contato.");
      return;
    }
    if (!(await Linking.canOpenURL(url))) {
      Alert.alert("Não foi possível abrir", "Verifique se há um navegador ou WhatsApp disponível no aparelho.");
      return;
    }
    await Linking.openURL(url);
  };

  const openNewStudentModal = async () => {
    const canAdd = await validateStudentAdditionAllowed(trainerId, totalStudents);
    if (!canAdd.allowed) {
      setPaywallVisible(true);
      return;
    }
    setNewStudentDraft(EMPTY_NEW_STUDENT_DRAFT);
    setNewStudentError("");
    setNewStudentModalVisible(true);
  };

  const closeNewStudentModal = () => {
    if (creatingStudent) return;
    setNewStudentModalVisible(false);
    setNewStudentError("");
  };

  const setNewStudentField = (field: keyof NewStudentDraft, value: string) => {
    setNewStudentDraft((current) => ({
      ...current,
      [field]:
        field === "whatsapp"
          ? formatPhoneInput(value)
          : field === "birthDate"
          ? formatDateInput(value)
          : field === "cpf"
          ? formatCpfInput(value)
          : value,
    }));
  };

  const saveNewStudent = async () => {
    setCreatingStudent(true);
    setNewStudentError("");
    const cleanName = newStudentDraft.fullName.trim();
    const cleanEmail = newStudentDraft.email.trim().toLowerCase();
    const cleanBirth = newStudentDraft.birthDate.trim();
    const cleanPassword = newStudentDraft.password.trim() || "123456";
    const fail = (message: string) => {
      setNewStudentError(message);
      setCreatingStudent(false);
    };
    if (!cleanName || cleanName.length < 2) return fail("Digite o nome completo do aluno.");
    if (!cleanBirth) return fail("Informe a data de nascimento do aluno.");
    if (!cleanEmail) return fail("E-mail é obrigatório para gerar o acesso do aluno ao aplicativo.");
    if (!isValidEmail(cleanEmail)) return fail("Digite um e-mail válido para o aluno.");

    try {
      const created = await createStudentProfile(
        {
          trainerId,
          fullName: cleanName,
          birthDate: cleanBirth,
          gender: newStudentDraft.gender,
          mainGoal: newStudentDraft.mainGoal,
          whatsapp: newStudentDraft.whatsapp,
          phone: newStudentDraft.whatsapp,
          email: cleanEmail,
          administrativeNotes: newStudentDraft.administrativeNotes,
        },
        trainerId,
        "trainer",
      );
      // Cria a conta de autenticação oficial do aluno vinculada ao personal
      const authRes = await createStudentUserByTrainer({
        trainerId,
        studentId: created.id,
        name: cleanName,
        email: cleanEmail,
        phone: newStudentDraft.whatsapp,
        cpf: newStudentDraft.cpf,
        password: cleanPassword,
      });
      setNewStudentModalVisible(false);
      setNewStudentDraft(EMPTY_NEW_STUDENT_DRAFT);
      setActiveFilter("all");
      setQuery("");
      await loadDashboard();
      setCreatedCredentials({
        name: cleanName,
        email: cleanEmail,
        password: authRes.tempPassword,
        whatsapp: newStudentDraft.whatsapp,
        studentId: created.id,
      });
    } catch (createError) {
      setNewStudentError(createError instanceof Error ? createError.message : "Não foi possível cadastrar o aluno.");
    } finally {
      setCreatingStudent(false);
    }
  };

  const chip = (key: string, label: string, count: number, active: boolean, onPress: () => void, onLongPress?: () => void) => (
    <TouchableOpacity
      key={key}
      style={[
        styles.chip,
        { backgroundColor: theme.card, borderColor: theme.cardBorder },
        active && { backgroundColor: brandColor, borderColor: brandColor },
      ]}
      onPress={onPress}
      onLongPress={onLongPress}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
    >
      <Text style={[styles.chipText, { color: active ? "#fff" : theme.textSecondary }]}>{label}</Text>
      <View style={[styles.chipCount, { backgroundColor: active ? "#fff" : `${brandColor}1F` }]}>
        <Text style={[styles.chipCountText, { color: brandColor }]}>{count}</Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />
      <ScrollView
        ref={tourScrollRef as never}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: layout.topPadding,
            paddingHorizontal: layout.horizontalPadding,
            paddingBottom: layout.tabBarContentPadding,
            maxWidth: layout.contentMaxWidth,
          },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadDashboard(true)} tintColor={brandColor} />}
      >
        <HomeReveal index={0}>
          <View style={styles.headerRow}>
            <View style={styles.flex}>
              <Text style={[styles.title, { color: theme.text }]} accessibilityRole="header">
                Alunos
              </Text>
              <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
                {dashboard ? `${filteredStudents.length} de ${totalStudents} aluno(s)` : "Sua carteira de alunos"}
              </Text>
            </View>
            <TourTarget id="students.add">
            <TouchableOpacity
              style={[styles.addButton, { backgroundColor: brandColor }]}
              onPress={openNewStudentModal}
              activeOpacity={0.75}
              accessibilityLabel="Novo aluno"
            >
              <Ionicons name="person-add-outline" size={16} color="#fff" />
              <Text style={styles.addButtonText}>Novo aluno</Text>
            </TouchableOpacity>
            </TourTarget>
          </View>
        </HomeReveal>

        {dashboard ? (
          <HomeReveal index={1}>
            <View style={styles.statsRow}>
              {([
                { key: "active", label: "Ativos", color: "#22C55E" },
                { key: "absent-recently", label: "Parados", color: "#F59E0B" },
                { key: "workout-expiring", label: "Vencendo", color: "#F59E0B" },
              ] as const).map((stat) => {
                const active = activeFilter === stat.key;
                return (
                  <TouchableOpacity
                    key={stat.key}
                    style={[
                      styles.stat,
                      { backgroundColor: theme.card, borderColor: active ? brandColor : theme.cardBorder },
                    ]}
                    onPress={() => setActiveFilter(active ? "all" : stat.key)}
                    activeOpacity={0.75}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={`${stat.label}: ${dashboard.filterCounts[stat.key] ?? 0}`}
                  >
                    <Text style={[styles.statValue, { color: theme.text }]}>{dashboard.filterCounts[stat.key] ?? 0}</Text>
                    <View style={styles.statLabelRow}>
                      <View style={[styles.statDot, { backgroundColor: stat.color }]} />
                      <Text style={[styles.statLabel, { color: theme.textSecondary }]} numberOfLines={1}>
                        {stat.label}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </HomeReveal>
        ) : null}

        <HomeReveal index={1}>
          <TourTarget id="students.link">
          <TouchableOpacity
            style={[styles.linkCard, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
            onPress={() => router.push("/trainer-registration-link" as never)}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="Link de cadastro"
          >
            <View style={[styles.iconBox, { backgroundColor: `${brandColor}1F` }]}>
              <Ionicons name="link-outline" size={18} color={brandColor} />
            </View>
            <View style={styles.flex}>
              <Text style={[styles.linkTitle, { color: theme.text }]}>Link de cadastro</Text>
              <Text style={[styles.linkHint, { color: theme.textSecondary }]} numberOfLines={1}>
                Envie para o aluno se cadastrar em {branding.businessName || "sua consultoria"}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
          </TouchableOpacity>
          </TourTarget>
        </HomeReveal>

        <HomeReveal index={2}>
          <TourTarget id="students.search">
          <View style={[styles.search, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
            <Ionicons name="search" size={17} color={brandColor} />
            <TextInput
              style={[styles.searchInput, { color: theme.text }]}
              value={query}
              onChangeText={setQuery}
              placeholder="Pesquisar aluno"
              placeholderTextColor={theme.placeholder}
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel="Pesquisar aluno"
            />
            {query ? (
              <TouchableOpacity onPress={() => setQuery("")} hitSlop={8} accessibilityLabel="Limpar busca">
                <Ionicons name="close-circle" size={18} color={theme.textMuted} />
              </TouchableOpacity>
            ) : null}
          </View>
          </TourTarget>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail}>
            {FILTER_OPTIONS.map((filter) =>
              chip(filter, STUDENT_FILTER_LABELS[filter], dashboard?.filterCounts[filter] ?? 0, activeFilter === filter, () =>
                setActiveFilter(filter),
              ),
            )}
            {customFilters.map((cf) =>
              chip(
                cf.id,
                cf.label,
                dashboard?.students.filter((s) => matchesCustom(s, cf)).length ?? 0,
                activeFilter === cf.id,
                () => setActiveFilter(cf.id),
                () =>
                  Alert.alert("Remover filtro", `Deseja remover o filtro personalizado "${cf.label}"?`, [
                    { text: "Cancelar", style: "cancel" },
                    { text: "Remover", style: "destructive", onPress: () => handleDeleteCustomFilter(cf.id) },
                  ]),
              ),
            )}
            <TouchableOpacity
              style={[styles.chip, styles.chipDashed, { borderColor: brandColor }]}
              onPress={() => setCustomFilterModalVisible(true)}
              activeOpacity={0.75}
            >
              <Ionicons name="add-circle-outline" size={15} color={brandColor} />
              <Text style={[styles.chipText, { color: brandColor }]}>Novo filtro</Text>
            </TouchableOpacity>
          </ScrollView>

          <View style={styles.sortRow}>
            <Text style={[styles.sortLabel, { color: theme.textMuted }]}>Ordenar</Text>
            {SORT_OPTIONS.map((opt) => {
              const active = sortBy === opt.key;
              return (
                <TouchableOpacity
                  key={opt.key}
                  onPress={() => setSortBy(opt.key)}
                  activeOpacity={0.75}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={[styles.sortPill, active && { backgroundColor: `${brandColor}1F` }]}
                >
                  <Text style={[styles.sortText, { color: active ? brandColor : theme.textSecondary }]} numberOfLines={1}>
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {activeFilter !== "all" || query ? (
            <View style={styles.metaRow}>
              <Text style={[styles.metaText, { color: theme.textMuted }]}>Lista filtrada</Text>
              <TouchableOpacity
                onPress={() => {
                  setActiveFilter("all");
                  setQuery("");
                }}
                hitSlop={8}
              >
                <Text style={[styles.metaAction, { color: brandColor }]}>Limpar filtros</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </HomeReveal>

        {loading && !dashboard ? (
          <View style={[styles.stateCard, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
            <ActivityIndicator color={brandColor} />
            <Text style={[styles.stateText, { color: theme.textSecondary }]}>Carregando alunos...</Text>
          </View>
        ) : error ? (
          <View style={[styles.stateCard, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
            <Ionicons name="alert-circle-outline" size={28} color={brandColor} />
            <Text style={[styles.stateTitle, { color: theme.text }]}>Falha ao carregar</Text>
            <Text style={[styles.stateText, { color: theme.textSecondary }]}>{error}</Text>
            <TouchableOpacity onPress={() => loadDashboard()} activeOpacity={0.75}>
              <Text style={[styles.metaAction, { color: brandColor }]}>Tentar novamente</Text>
            </TouchableOpacity>
          </View>
        ) : dashboard && filteredStudents.length ? (
          filteredStudents.map((student, i) => (
            <HomeReveal key={student.id} index={3 + Math.min(i, 6)}>
              <StudentCard
                student={student}
                brandColor={brandColor}
                onOpen={() => openStudent(student.id)}
                onMore={() => setActionStudent(student)}
              />
            </HomeReveal>
          ))
        ) : dashboard ? (
          <View style={[styles.stateCard, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
            <View style={[styles.emptyIcon, { backgroundColor: `${brandColor}1F` }]}>
              <Ionicons name={totalStudents ? "search-outline" : "people-outline"} size={24} color={brandColor} />
            </View>
            <Text style={[styles.stateTitle, { color: theme.text }]}>
              {totalStudents ? "Nenhum aluno encontrado" : "Nenhum aluno ainda"}
            </Text>
            <Text style={[styles.stateText, { color: theme.textSecondary }]}>
              {totalStudents
                ? "Ajuste a busca ou remova os filtros para ver outros alunos."
                : "Cadastre o primeiro aluno ou envie o link de cadastro."}
            </Text>
            <TouchableOpacity
              onPress={
                totalStudents
                  ? () => {
                      setActiveFilter("all");
                      setQuery("");
                    }
                  : openNewStudentModal
              }
              activeOpacity={0.75}
              style={[styles.emptyBtn, { backgroundColor: brandColor }]}
            >
              <Text style={styles.addButtonText}>{totalStudents ? "Limpar filtros" : "Cadastrar aluno"}</Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </ScrollView>

      <NewStudentModal
        visible={newStudentModalVisible}
        draft={newStudentDraft}
        saving={creatingStudent}
        error={newStudentError}
        onClose={closeNewStudentModal}
        onChangeField={setNewStudentField}
        onSave={saveNewStudent}
      />

      <StudentCreatedCredentialsModal
        visible={Boolean(createdCredentials)}
        credentials={createdCredentials}
        trainerName={branding.displayName || dashboard?.trainer.name || name}
        onClose={() => {
          const targetId = createdCredentials?.studentId;
          setCreatedCredentials(null);
          if (targetId) openStudent(targetId);
        }}
      />

      <StudentActionSheet
        student={actionStudent}
        brandColor={brandColor}
        onClose={() => setActionStudent(null)}
        actions={
          actionStudent
            ? [
                { key: "profile", label: "Abrir ficha do aluno", icon: "person-outline", onPress: () => openStudent(actionStudent.id) },
                {
                  key: "message",
                  label: "Enviar mensagem",
                  icon: "chatbubble-outline",
                  onPress: () => router.push({ pathname: "/messages" as never, params: { studentId: actionStudent.id } }),
                },
                {
                  key: "training",
                  label: "Treino",
                  icon: "barbell-outline",
                  onPress: () => router.push({ pathname: "/training" as never, params: { studentId: actionStudent.id } }),
                },
                { key: "assessment", label: "Nova avaliação", icon: "clipboard-outline", onPress: () => router.push("/assessment-editor" as never) },
                { key: "whatsapp", label: "WhatsApp", icon: "logo-whatsapp", onPress: () => void openStudentWhatsApp(actionStudent) },
                {
                  key: "pdf",
                  label: "Baixar treino em PDF",
                  icon: "document-text-outline",
                  onPress: () =>
                    void shareStudentWorkoutAsPdf(trainerId, actionStudent.id, actionStudent.name, actionStudent.avatar),
                },
              ]
            : []
        }
      />

      <CustomFilterModal
        visible={customFilterModalVisible}
        color={brandColor}
        label={newFilterLabel}
        query={newFilterQuery}
        onChangeLabel={setNewFilterLabel}
        onChangeQuery={setNewFilterQuery}
        onClose={() => setCustomFilterModalVisible(false)}
        onSave={handleSaveCustomFilter}
      />

      <PaywallModal
        visible={paywallVisible}
        onClose={() => setPaywallVisible(false)}
        userId={trainerId}
        onSuccess={() => loadDashboard(true)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { width: "100%", alignSelf: "center" },
  flex: { flex: 1, minWidth: 0 },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 16 },
  title: { fontSize: 28, fontWeight: "800", letterSpacing: -0.5 },
  subtitle: { fontSize: 13, marginTop: 2 },
  addButton: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, height: 40, borderRadius: 999 },
  addButtonText: { color: "#fff", fontWeight: "800", fontSize: 13 },
  statsRow: { flexDirection: "row", gap: 8, marginBottom: 12 },
  stat: { flex: 1, minWidth: 0, borderWidth: 1, borderRadius: 18, paddingVertical: 10, paddingHorizontal: 12 },
  statValue: { fontSize: 22, fontWeight: "800", fontVariant: ["tabular-nums"] },
  statLabelRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 },
  statDot: { width: 7, height: 7, borderRadius: 999 },
  statLabel: { fontSize: 12, fontWeight: "700", flexShrink: 1 },
  sortRow: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 12, flexWrap: "wrap" },
  sortLabel: { fontSize: 12, fontWeight: "700", marginRight: 4 },
  sortPill: { height: 28, paddingHorizontal: 10, borderRadius: 999, justifyContent: "center" },
  sortText: { fontSize: 12, fontWeight: "700" },
  emptyIcon: { width: 48, height: 48, borderRadius: 14, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  emptyBtn: { marginTop: 8, height: 40, paddingHorizontal: 18, borderRadius: 999, justifyContent: "center" },
  linkCard: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 20, borderWidth: 1, marginBottom: 14 },
  iconBox: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  linkTitle: { fontSize: 15, fontWeight: "800" },
  linkHint: { fontSize: 12, marginTop: 2 },
  search: { flexDirection: "row", alignItems: "center", gap: 8, height: 46, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1, marginBottom: 12 },
  searchInput: { flex: 1, fontSize: 15, paddingVertical: 0 },
  rail: { gap: 8, paddingBottom: 12 },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, height: 34, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1 },
  chipDashed: { borderStyle: "dashed", backgroundColor: "transparent" },
  chipText: { fontSize: 13, fontWeight: "700" },
  chipCount: { minWidth: 20, height: 20, borderRadius: 999, paddingHorizontal: 6, alignItems: "center", justifyContent: "center" },
  chipCountText: { fontSize: 11, fontWeight: "800" },
  metaRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  metaText: { fontSize: 12, fontWeight: "600" },
  metaAction: { fontSize: 13, fontWeight: "800" },
  stateCard: { alignItems: "center", gap: 8, padding: 24, borderRadius: 20, borderWidth: 1 },
  stateTitle: { fontSize: 16, fontWeight: "800" },
  stateText: { fontSize: 13, textAlign: "center" },
});
