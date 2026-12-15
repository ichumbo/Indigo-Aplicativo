import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  Alert,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { useCurrentSession } from "@/hooks/use-current-session";
import {
  StudentProfile,
  listStudentProfilesForTrainer,
} from "@/services/student-profile-store";
import { RankingBoard, type RankingItem } from "@/components/trainer-ranking/ranking-board";
import { useTrainerBranding } from "@/hooks/use-trainer-branding";
import { StandardScreenHeader } from "@/components/StandardScreenHeader";
import { createThemedStyleSheet, getActiveBrandColor } from "@/services/theme-store";

// Design Tokens - DragonCorp Crimson Red Visual Identity
const BG_DARK = "#0f0f0f";
const CARD_BG = "#181818";
const CARD_SOFT = "#222222";
const BORDER_COLOR = "#2e2e2e";
const ACCENT_RED = getActiveBrandColor();
const TEXT_WHITE = "#ffffff";
const TEXT_MUTED = "#9a9a9a";

type FrequencyPeriod = "7d" | "30d" | "90d" | "all";

type StudentFrequencyItem = {
  id: string;
  name: string;
  avatar?: string;
  totalWorkouts: number;
  monthlyWorkouts: Record<string, number>; // "2026-08": 6
  monthTrainingDays: number[]; // [3, 4, 5, 11, 12, 14]
  workoutHistory: WorkoutHistoryItem[];
  /** Dias (YYYY-MM-DD) com treino registrado; ausente = sem histórico datado. */
  trainingDayKeys?: string[];
};

type WorkoutHistoryItem = {
  id: string;
  workoutName: string;
  dateFormatted: string; // "14 - Sexta-Feira · 09:37"
  day: number;
  monthYear: string; // "2026-08"
  rating: number; // 5
  comment: string; // "Perfeito"
};

const FREQUENCY_PERIODS: { id: FrequencyPeriod; label: string }[] = [
  { id: "7d", label: "7 dias" },
  { id: "30d", label: "30 dias" },
  { id: "90d", label: "90 dias" },
  { id: "all", label: "Tudo" },
];

const PERIOD_DAYS: Record<FrequencyPeriod, number | null> = { "7d": 7, "30d": 30, "90d": 90, all: null };

// Estimativa usada só quando o aluno não tem treinos datados (dados de demonstração).
const PERIOD_MULTIPLIER: Record<FrequencyPeriod, number> = { "7d": 0.08, "30d": 0.22, "90d": 0.5, all: 1 };

function countTrainingDays(dayKeys: string[], period: FrequencyPeriod) {
  const days = PERIOD_DAYS[period];
  if (days === null) return dayKeys.length;
  const since = Date.now() - days * 86400000;
  return dayKeys.filter((key) => new Date(key).getTime() >= since).length;
}

// Dados completos e realistas baseados nas referências
const DEFAULT_FREQUENCY_STUDENTS: StudentFrequencyItem[] = [
  {
    id: "student-tatiane",
    name: "Tatiane Câmara",
    avatar: "https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=150",
    totalWorkouts: 62,
    monthlyWorkouts: {
      "2026-08": 6,
      "2026-07": 9,
      "2026-06": 8,
      "2026-05": 9,
      "2026-04": 8,
      "2026-03": 8,
      "2026-02": 7,
      "2026-01": 7,
    },
    monthTrainingDays: [3, 4, 5, 11, 12, 14],
    workoutHistory: [
      {
        id: "w-1",
        workoutName: "Inferiores Completo",
        dateFormatted: "14 - Sexta-Feira · 09:37",
        day: 14,
        monthYear: "2026-08",
        rating: 5,
        comment: "Perfeito",
      },
      {
        id: "w-2",
        workoutName: "Superiores Completo",
        dateFormatted: "12 - Quarta-Feira · 15:50",
        day: 12,
        monthYear: "2026-08",
        rating: 5,
        comment: "Ótimo",
      },
      {
        id: "w-3",
        workoutName: "Inferiores Completo",
        dateFormatted: "11 - Terça-Feira · 14:18",
        day: 11,
        monthYear: "2026-08",
        rating: 5,
        comment: "Bom",
      },
      {
        id: "w-4",
        workoutName: "Core & Funcional",
        dateFormatted: "05 - Quarta-Feira · 18:20",
        day: 5,
        monthYear: "2026-08",
        rating: 5,
        comment: "Excelente rendimento",
      },
      {
        id: "w-5",
        workoutName: "Superiores Completo",
        dateFormatted: "04 - Terça-Feira · 07:15",
        day: 4,
        monthYear: "2026-08",
        rating: 5,
        comment: "Treino intenso",
      },
      {
        id: "w-6",
        workoutName: "Inferiores Completo",
        dateFormatted: "03 - Segunda-Feira · 19:40",
        day: 3,
        monthYear: "2026-08",
        rating: 5,
        comment: "Muito bom",
      },
    ],
  },
  {
    id: "student-renata",
    name: "Renata Saalfeld",
    avatar: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150",
    totalWorkouts: 53,
    monthlyWorkouts: { "2026-08": 5, "2026-07": 8, "2026-06": 8 },
    monthTrainingDays: [2, 4, 6, 9, 13],
    workoutHistory: [
      {
        id: "w-r1",
        workoutName: "Glúteos & Posterior",
        dateFormatted: "13 - Quinta-Feira · 08:30",
        day: 13,
        monthYear: "2026-08",
        rating: 5,
        comment: "Cargas aumentadas",
      },
      {
        id: "w-r2",
        workoutName: "Membros Superiores",
        dateFormatted: "09 - Domingo · 10:15",
        day: 9,
        monthYear: "2026-08",
        rating: 5,
        comment: "Excelente",
      },
    ],
  },
  {
    id: "student-charles",
    name: "Charles Nóbrega",
    avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150",
    totalWorkouts: 42,
    monthlyWorkouts: { "2026-08": 5, "2026-07": 7, "2026-06": 6 },
    monthTrainingDays: [3, 5, 8, 10, 13],
    workoutHistory: [
      {
        id: "w-c1",
        workoutName: "Elite A - Hipertrofia",
        dateFormatted: "13 - Quinta-Feira · 18:00",
        day: 13,
        monthYear: "2026-08",
        rating: 5,
        comment: "Sem dores, técnica perfeita",
      },
    ],
  },
  {
    id: "student-itamar",
    name: "Itamar Ferreira",
    avatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150",
    totalWorkouts: 16,
    monthlyWorkouts: { "2026-08": 4, "2026-07": 5 },
    monthTrainingDays: [4, 7, 11, 14],
    workoutHistory: [],
  },
  {
    id: "student-ane",
    name: "Ane Caroline",
    avatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150",
    totalWorkouts: 14,
    monthlyWorkouts: { "2026-08": 3, "2026-07": 4 },
    monthTrainingDays: [5, 9, 12],
    workoutHistory: [],
  },
  {
    id: "student-suzana",
    name: "Suzana Souza",
    avatar: "https://images.unsplash.com/photo-1517841905240-472988babdf9?w=150",
    totalWorkouts: 12,
    monthlyWorkouts: { "2026-08": 3, "2026-07": 4 },
    monthTrainingDays: [3, 7, 10],
    workoutHistory: [],
  },
  {
    id: "student-daisemar",
    name: "Daisemar Massini",
    avatar: "https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=150",
    totalWorkouts: 4,
    monthlyWorkouts: { "2026-08": 2, "2026-07": 2 },
    monthTrainingDays: [5, 12],
    workoutHistory: [],
  },
  {
    id: "student-cleiber",
    name: "Cleiber Viana",
    avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150",
    totalWorkouts: 3,
    monthlyWorkouts: { "2026-08": 2, "2026-07": 1 },
    monthTrainingDays: [6, 13],
    workoutHistory: [],
  },
  {
    id: "student-dulce",
    name: "Dulce",
    avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150",
    totalWorkouts: 2,
    monthlyWorkouts: { "2026-08": 1, "2026-07": 1 },
    monthTrainingDays: [8],
    workoutHistory: [],
  },
  {
    id: "student-bruna",
    name: "Bruna Cavalcante",
    avatar: "https://images.unsplash.com/photo-1517841905240-472988babdf9?w=150",
    totalWorkouts: 1,
    monthlyWorkouts: { "2026-08": 1 },
    monthTrainingDays: [11],
    workoutHistory: [],
  },
];

const MONTHS_NAMES = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"
];

export default function TrainerRankingFrequencyScreen() {
  const { session, loadingSession } = useCurrentSession();
  const { primaryColor } = useTrainerBranding();
  const brandColor = primaryColor || ACCENT_RED;
  const brandFill = { backgroundColor: brandColor, borderColor: brandColor };
  const [profiles, setProfiles] = useState<StudentProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Estados da tela de ranking
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedPeriod, setSelectedPeriod] = useState<FrequencyPeriod>("30d");

  // Estado do aluno selecionado para a visão "Frequência do Aluno"
  const [selectedStudent, setSelectedStudent] = useState<StudentFrequencyItem | null>(null);

  // Estados da visão de frequência do aluno
  const [frequencyTab, setFrequencyTab] = useState<"month" | "year">("month");
  const [currentYear, setCurrentYear] = useState(2026);
  const [currentMonthIndex, setCurrentMonthIndex] = useState(7); // 7 = Agosto (0-indexed)

  const loadData = useCallback(async (asRefresh = false) => {
    if (!session) return;
    if (asRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const studentProfiles = await listStudentProfilesForTrainer(
        session.user.id,
        session.user.id,
        session.user.role === "TRAINER" ? "trainer" : "admin"
      );
      setProfiles(studentProfiles);
    } catch (error) {
      console.error("Erro ao carregar lista de frequência:", error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [session]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  // Combina perfis reais com os dados padrão
  const studentsList = useMemo(() => {
    const fromProfiles: StudentFrequencyItem[] = profiles.map((p) => {
      const total = p.frequency.completedSessions || 12;
      const trainingDayKeys = Array.from(
        new Set(p.executedSets.filter((set) => set.completed && set.date).map((set) => set.date.slice(0, 10)))
      );
      return {
        trainingDayKeys: trainingDayKeys.length ? trainingDayKeys : undefined,
        id: p.id,
        name: p.registration.fullName,
        avatar: p.registration.avatar,
        totalWorkouts: total,
        monthlyWorkouts: { "2026-08": Math.min(total, 6) },
        monthTrainingDays: [3, 5, 10, 12, 14],
        workoutHistory: DEFAULT_FREQUENCY_STUDENTS[0].workoutHistory,
      };
    });

    const combined = fromProfiles.length >= 8
      ? fromProfiles
      : [...fromProfiles, ...DEFAULT_FREQUENCY_STUDENTS.filter(
          (d) => !fromProfiles.some((p) => p.name.toLowerCase() === d.name.toLowerCase())
        )];

    // Filtragem por busca
    const filtered = combined.filter((item) =>
      !searchQuery.trim() || item.name.toLowerCase().includes(searchQuery.trim().toLowerCase())
    );

    // Contagem por período: real quando há treinos datados; senão estimativa.
    return filtered
      .map((item) => ({
        ...item,
        totalWorkouts: item.trainingDayKeys
          ? countTrainingDays(item.trainingDayKeys, selectedPeriod)
          : Math.max(1, Math.round(item.totalWorkouts * PERIOD_MULTIPLIER[selectedPeriod])),
      }))
      .sort((a, b) => b.totalWorkouts - a.totalWorkouts);
  }, [profiles, searchQuery, selectedPeriod]);

  const rankingItems = useMemo<RankingItem[]>(
    () =>
      studentsList.map((item) => ({
        id: item.id,
        name: item.name,
        avatar: item.avatar,
        value: item.totalWorkouts,
        display: String(item.totalWorkouts),
        unit: item.totalWorkouts === 1 ? "treino" : "treinos",
        subtitle:
          item.totalWorkouts > 25 ? "Alta frequência" : item.totalWorkouts > 10 ? "Frequência regular" : "Iniciando treinos",
      })),
    [studentsList]
  );

  // Contagem de treinos do aluno no mês atual
  const selectedStudentMonthCount = useMemo(() => {
    if (!selectedStudent) return 0;
    const key = `${currentYear}-${String(currentMonthIndex + 1).padStart(2, "0")}`;
    return selectedStudent.monthlyWorkouts[key] || selectedStudent.monthTrainingDays.length || 6;
  }, [currentMonthIndex, currentYear, selectedStudent]);

  // Excluir registro de treino com confirmação
  const handleDeleteWorkout = (workoutId: string) => {
    Alert.alert(
      "Excluir Treino",
      "Deseja realmente remover este registro de treino?",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Excluir",
          style: "destructive",
          onPress: () => {
            if (selectedStudent) {
              const updatedHistory = selectedStudent.workoutHistory.filter((w) => w.id !== workoutId);
              setSelectedStudent({
                ...selectedStudent,
                workoutHistory: updatedHistory,
              });
            }
          },
        },
      ]
    );
  };

  const handlePrevMonth = () => {
    if (currentMonthIndex === 0) {
      setCurrentMonthIndex(11);
      setCurrentYear((y) => y - 1);
    } else {
      setCurrentMonthIndex((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonthIndex === 11) {
      setCurrentMonthIndex(0);
      setCurrentYear((y) => y + 1);
    } else {
      setCurrentMonthIndex((m) => m + 1);
    }
  };

  // =========================================================================
  // TELA 2: FREQUÊNCIA DO ALUNO (SCREENSHOT 3)
  // =========================================================================
  if (selectedStudent) {
    const monthNameFormatted = `${MONTHS_NAMES[currentMonthIndex]} de ${currentYear}`;
    const trainedDaysSet = new Set(selectedStudent.monthTrainingDays);

    return (
      <View style={styles.container}>
        <StatusBar barStyle="light-content" />

        {/* CABEÇALHO PADRONIZADO COM O NOME DO ALUNO */}
        <StandardScreenHeader
          title={selectedStudent.name}
          onBack={() => setSelectedStudent(null)}
          actions={
            profiles.some((p) => p.id === selectedStudent.id)
              ? [
                  {
                    icon: "person-circle-outline",
                    accessibilityLabel: "Abrir perfil do aluno",
                    onPress: () => router.push({ pathname: "/profile" as never, params: { studentId: selectedStudent.id } }),
                  },
                ]
              : undefined
          }
        />

        <ScrollView style={styles.studentFreqScrollView} showsVerticalScrollIndicator={false}>
          {/* ABAS MÊS | ANO */}
          <View style={styles.freqTabsContainer}>
            <TouchableOpacity
              style={[styles.freqTab, frequencyTab === "month" && [styles.freqTabActive, brandFill]]}
              onPress={() => setFrequencyTab("month")}
              activeOpacity={0.8}
            >
              <Text style={[styles.freqTabText, frequencyTab === "month" && styles.freqTabTextActive]}>
                Mês
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.freqTab, frequencyTab === "year" && [styles.freqTabActive, brandFill]]}
              onPress={() => setFrequencyTab("year")}
              activeOpacity={0.8}
            >
              <Text style={[styles.freqTabText, frequencyTab === "year" && styles.freqTabTextActive]}>
                Ano
              </Text>
            </TouchableOpacity>
          </View>

          {frequencyTab === "month" ? (
            <>
              {/* NAVEGAÇÃO DE MÊS */}
              <View style={styles.monthNavRow}>
                <TouchableOpacity style={styles.monthNavArrow} onPress={handlePrevMonth}>
                  <Ionicons name="chevron-back" size={20} color={TEXT_MUTED} />
                </TouchableOpacity>

                <Text style={styles.monthNavTitle}>{monthNameFormatted}</Text>

                <TouchableOpacity style={styles.monthNavArrow} onPress={handleNextMonth}>
                  <Ionicons name="chevron-forward" size={20} color={TEXT_MUTED} />
                </TouchableOpacity>
              </View>

              {/* CABEÇALHO DOS DIAS DA SEMANA */}
              <View style={styles.calendarWeekHeader}>
                {["D", "S", "T", "Q", "Q", "S", "S"].map((d, i) => (
                  <Text key={i} style={styles.calendarWeekText}>
                    {d}
                  </Text>
                ))}
              </View>

              {/* GRID DO CALENDÁRIO MENSAL */}
              <View style={styles.calendarDaysGrid}>
                {/* Offset para o dia da semana inicial de agosto 2026 (Sábado = 6 vazios) */}
                <View style={styles.calEmptyCell} />
                <View style={styles.calEmptyCell} />
                <View style={styles.calEmptyCell} />
                <View style={styles.calEmptyCell} />
                <View style={styles.calEmptyCell} />
                <View style={styles.calEmptyCell} />
                <View style={styles.calDayCell}>
                  <Text style={styles.calDayText}>1</Text>
                </View>

                {[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31].map(
                  (day) => {
                    const hasTrained = trainedDaysSet.has(day);

                    return (
                      <View key={day} style={styles.calDayCell}>
                        {hasTrained ? (
                          <View style={[styles.calTrainedCircle, brandFill]}>
                            <Text style={styles.calTrainedText}>{day}</Text>
                          </View>
                        ) : (
                          <Text style={styles.calDayText}>{day}</Text>
                        )}
                      </View>
                    );
                  }
                )}
              </View>

              {/* BANNER DE RESUMO (SEU ALUNO TREINOU X VEZES ESSE MÊS) */}
              <View style={styles.summaryMonthCard}>
                <View style={styles.summaryMonthIconBox}>
                  <Ionicons name="flame" size={18} color={brandColor} />
                </View>
                <View style={styles.summaryMonthContent}>
                  <Text style={styles.summaryMonthLabel}>Frequência no Mês</Text>
                  <Text style={styles.summaryMonthText}>
                    <Text style={[styles.summaryMonthHighlight, { color: brandColor }]}>{selectedStudentMonthCount}</Text>{" "}
                    {selectedStudentMonthCount === 1 ? "treino realizado" : "treinos realizados"}
                  </Text>
                </View>
                <View style={styles.summaryMonthBadge}>
                  <Ionicons name="checkmark-circle" size={13} color="#22C55E" />
                  <Text style={styles.summaryMonthBadgeText}>Ativo</Text>
                </View>
              </View>

              {/* HISTÓRICO DE TREINOS DO MÊS */}
              <View style={styles.workoutHistoryList}>
                {selectedStudent.workoutHistory.map((item) => (
                  <View key={item.id} style={styles.workoutHistoryCard}>
                    {/* ÍCONE DE HALTERE */}
                    <View style={styles.workoutIconBox}>
                      <Ionicons name="barbell-outline" size={18} color="#FFFFFF" />
                    </View>

                    {/* DETALHES DO TREINO */}
                    <View style={styles.workoutDetails}>
                      <View style={styles.workoutHeaderRow}>
                        <Text style={styles.workoutName} numberOfLines={1}>
                          {item.workoutName}
                        </Text>
                        {/* 5 ESTRELAS DOURADAS */}
                        <View style={styles.starsRow}>
                          {[1, 2, 3, 4, 5].map((s) => (
                            <Ionicons key={s} name="star" size={12} color="#F59E0B" />
                          ))}
                        </View>
                      </View>

                      <View style={styles.workoutMetaRow}>
                        <Ionicons name="calendar-outline" size={12} color="#71717A" />
                        <Text style={styles.workoutDate}>{item.dateFormatted}</Text>
                      </View>

                      {item.comment ? (
                        <View style={styles.commentBox}>
                          <Ionicons name="chatbubble-ellipses-outline" size={12} color="#A1A1AA" />
                          <Text style={styles.workoutComment} numberOfLines={2}>
                            {item.comment}
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    {/* BOTÃO EXCLUIR TREINO */}
                    <TouchableOpacity
                      style={styles.deleteWorkoutBtn}
                      onPress={() => handleDeleteWorkout(item.id)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      activeOpacity={0.7}
                      accessibilityLabel="Excluir treino"
                    >
                      <Ionicons name="trash-outline" size={16} color="#71717A" />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            </>
          ) : (
            /* VISÃO ANUAL */
            <View style={styles.yearViewContainer}>
              <View style={styles.summaryMonthCard}>
                <Text style={styles.summaryMonthText}>
                  Total de <Text style={[styles.summaryMonthHighlight, { color: brandColor }]}>{selectedStudent.totalWorkouts}</Text> treinos em {currentYear}
                </Text>
              </View>

              <View style={styles.yearMonthsGrid}>
                {MONTHS_NAMES.map((month, idx) => {
                  const key = `${currentYear}-${String(idx + 1).padStart(2, "0")}`;
                  const count = selectedStudent.monthlyWorkouts[key] || (idx <= currentMonthIndex ? ((idx * 7) % 5) + 4 : 0);

                  return (
                    <View key={month} style={styles.yearMonthCard}>
                      <Text style={styles.yearMonthName}>{month}</Text>
                      <Text style={styles.yearMonthCount}>{count} treinos</Text>
                      <View style={styles.yearProgressBar}>
                        <View
                          style={[
                            styles.yearProgressFill,
                            brandFill,
                            { width: `${Math.min(100, (count / 12) * 100)}%` },
                          ]}
                        />
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>
          )}
        </ScrollView>
      </View>
    );
  }
  // =========================================================================
  // TELA 1: RANKING DE FREQUÊNCIA (pódio + lista, base compartilhada)
  // =========================================================================
  return (
    <RankingBoard<FrequencyPeriod, never>
      title="Ranking de Frequência"
      metricLabel={`Treinos · ${FREQUENCY_PERIODS.find((p) => p.id === selectedPeriod)?.label ?? ""}`}
      items={rankingItems}
      loading={loadingSession || (loading && !refreshing)}
      refreshing={refreshing}
      onRefresh={() => loadData(true)}
      onOpen={(item) => {
        const student = studentsList.find((s) => s.id === item.id);
        if (student) setSelectedStudent(student);
      }}
      query={searchQuery}
      onQueryChange={setSearchQuery}
      periods={FREQUENCY_PERIODS}
      period={selectedPeriod}
      onPeriodChange={setSelectedPeriod}
      emptyTitle="Nenhum aluno encontrado"
      emptyText="Tente outro nome ou outro período."
    />
  );
}

const styles = createThemedStyleSheet({
  container: {
    flex: 1,
    backgroundColor: BG_DARK,
  },
  centerContainer: {
    flex: 1,
    backgroundColor: BG_DARK,
    alignItems: "center",
    justifyContent: "center",
  },
  loadingText: {
    color: TEXT_MUTED,
    fontSize: 14,
    marginTop: 12,
  },

  // TOP BAR
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: BORDER_COLOR,
  },
  screenTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#FFFFFF",
    letterSpacing: -0.2,
  },
  screenTitleStudentName: {
    fontSize: 18,
    fontWeight: "700",
    color: "#FFFFFF",
    letterSpacing: -0.2,
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#161616",
    borderWidth: 1,
    borderColor: BORDER_COLOR,
    alignItems: "center",
    justifyContent: "center",
  },
  filterButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#161616",
    borderWidth: 1,
    borderColor: BORDER_COLOR,
    alignItems: "center",
    justifyContent: "center",
  },

  // CAMPO DE BUSCA
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: CARD_BG,
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 8,
    borderRadius: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: BORDER_COLOR,
    height: 42,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    color: TEXT_WHITE,
    fontSize: 14,
    paddingVertical: 0,
    fontWeight: "500",
  },
  clearSearchBtn: {
    padding: 4,
  },

  // LISTA RANQUEADA
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 40,
  },
  rankingCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: CARD_BG,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: BORDER_COLOR,
  },
  rankingCardFirst: {
    borderColor: "rgba(217, 0, 0, 0.4)",
    backgroundColor: "#181414",
  },
  rankingCardSecond: {
    borderColor: "rgba(255, 255, 255, 0.18)",
  },
  rankingCardThird: {
    borderColor: "rgba(230, 126, 34, 0.22)",
  },
  rankPositionBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: "#141414",
    borderWidth: 1,
    borderColor: "#282828",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  rankBadgeFirst: {
    backgroundColor: "rgba(217, 0, 0, 0.18)",
    borderColor: "rgba(217, 0, 0, 0.5)",
  },
  rankBadgeSecond: {
    backgroundColor: "rgba(255, 255, 255, 0.1)",
    borderColor: "rgba(255, 255, 255, 0.25)",
  },
  rankBadgeThird: {
    backgroundColor: "rgba(230, 126, 34, 0.12)",
    borderColor: "rgba(230, 126, 34, 0.3)",
  },
  rankPositionText: {
    color: "#8e8e8e",
    fontSize: 14,
    fontWeight: "900",
  },
  rankTextFirst: {
    color: "#ff4d4d",
  },
  rankTextSecond: {
    color: "#ffffff",
  },
  rankTextThird: {
    color: "#f39c12",
  },
  studentAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: CARD_SOFT,
    borderWidth: 1.5,
    borderColor: BORDER_COLOR,
  },
  studentAvatarFirst: {
    borderColor: ACCENT_RED,
  },
  studentNameWrap: {
    flex: 1,
    marginLeft: 12,
    justifyContent: "center",
  },
  studentNameText: {
    color: TEXT_WHITE,
    fontSize: 15,
    fontWeight: "800",
  },
  studentSubtext: {
    color: TEXT_MUTED,
    fontSize: 11,
    fontWeight: "600",
    marginTop: 2,
  },
  frequencyPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: "#1c1c1c",
    borderWidth: 1,
    borderColor: "#2c2c2c",
    marginRight: 6,
  },
  frequencyPillFirst: {
    borderColor: "rgba(217, 0, 0, 0.35)",
    backgroundColor: "rgba(217, 0, 0, 0.12)",
  },
  frequencyCountText: {
    color: TEXT_WHITE,
    fontSize: 14,
    fontWeight: "900",
  },
  frequencyCountTextFirst: {
    color: "#ff4d4d",
  },
  frequencyUnitText: {
    color: "#888888",
    fontSize: 10,
    fontWeight: "700",
  },
  chevronIcon: {
    marginLeft: 2,
  },

  // ESTADO VAZIO
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 60,
    paddingHorizontal: 24,
  },
  emptyTitle: {
    color: TEXT_WHITE,
    fontSize: 16,
    fontWeight: "800",
    marginTop: 16,
    textAlign: "center",
  },
  emptySubtitle: {
    color: TEXT_MUTED,
    fontSize: 13,
    textAlign: "center",
    marginTop: 6,
    lineHeight: 18,
  },

  // POPOVER DE FILTRO
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.75)",
    justifyContent: "flex-start",
    alignItems: "flex-end",
    paddingRight: 16,
  },
  popoverContainer: {
    width: 260,
    backgroundColor: "#1e1e1e",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BORDER_COLOR,
    paddingVertical: 8,
  },
  popoverHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 0.5,
    borderBottomColor: "#2c2c2c",
  },
  popoverTitle: {
    color: TEXT_WHITE,
    fontSize: 14,
    fontWeight: "800",
  },
  popoverOptionRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 0.5,
    borderBottomColor: "#282828",
    gap: 10,
  },
  popoverOptionRowActive: {
    backgroundColor: "#262626",
  },
  radioCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: TEXT_MUTED,
    alignItems: "center",
    justifyContent: "center",
  },
  radioCircleActive: {
    backgroundColor: ACCENT_RED,
    borderColor: ACCENT_RED,
  },
  popoverOptionLabel: {
    color: TEXT_MUTED,
    fontSize: 14,
    fontWeight: "600",
  },
  popoverOptionLabelActive: {
    color: TEXT_WHITE,
    fontWeight: "700",
  },

  // =========================================================================
  // ESTILOS DA TELA: FREQUÊNCIA DO ALUNO
  // =========================================================================
  studentFreqScrollView: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  freqTabsContainer: {
    flexDirection: "row",
    backgroundColor: CARD_BG,
    borderRadius: 10,
    padding: 4,
    borderWidth: 1,
    borderColor: BORDER_COLOR,
    marginBottom: 16,
  },
  freqTab: {
    flex: 1,
    paddingVertical: 9,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 7,
  },
  freqTabActive: {
    backgroundColor: ACCENT_RED,
  },
  freqTabText: {
    fontSize: 14,
    fontWeight: "700",
    color: TEXT_MUTED,
  },
  freqTabTextActive: {
    color: "#ffffff",
    fontWeight: "800",
  },

  // NAVEGAÇÃO DE MÊS
  monthNavRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
    paddingHorizontal: 8,
  },
  monthNavArrow: {
    padding: 6,
  },
  monthNavTitle: {
    color: TEXT_WHITE,
    fontSize: 17,
    fontWeight: "800",
  },

  // CALENDÁRIO SEMANAL E GRID
  calendarWeekHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 12,
    paddingHorizontal: 4,
  },
  calendarWeekText: {
    color: TEXT_MUTED,
    fontSize: 13,
    fontWeight: "700",
    width: 40,
    textAlign: "center",
  },
  calendarDaysGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    paddingHorizontal: 4,
    marginBottom: 16,
  },
  calDayCell: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    marginVertical: 4,
  },
  calEmptyCell: {
    width: 40,
    height: 40,
    marginVertical: 4,
  },
  calDayText: {
    color: TEXT_WHITE,
    fontSize: 14,
    fontWeight: "600",
  },
  calTrainedCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: ACCENT_RED,
    alignItems: "center",
    justifyContent: "center",
  },
  calTrainedText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "800",
  },

  // BANNER DE RESUMO DO MÊS
  summaryMonthCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#16161B",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#262630",
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 16,
    gap: 12,
  },
  summaryMonthIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: "rgba(217, 0, 0, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(217, 0, 0, 0.25)",
    alignItems: "center",
    justifyContent: "center",
  },
  summaryMonthContent: {
    flex: 1,
  },
  summaryMonthLabel: {
    color: "#71717A",
    fontSize: 11.5,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.3,
  },
  summaryMonthText: {
    color: "#FFFFFF",
    fontSize: 14.5,
    fontWeight: "700",
    marginTop: 1,
  },
  summaryMonthHighlight: {
    color: "#D90000",
    fontSize: 16,
    fontWeight: "800",
  },
  summaryMonthBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(34, 197, 94, 0.1)",
    borderWidth: 1,
    borderColor: "rgba(34, 197, 94, 0.25)",
    borderRadius: 20,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  summaryMonthBadgeText: {
    color: "#22C55E",
    fontSize: 11,
    fontWeight: "700",
  },

  // HISTÓRICO DE TREINOS
  workoutHistoryList: {
    gap: 10,
    marginBottom: 40,
  },
  workoutHistoryCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#16161B",
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: "#262630",
    gap: 12,
  },
  workoutIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: "#1D1D26",
    borderWidth: 1,
    borderColor: "#2A2A38",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  workoutDetails: {
    flex: 1,
    minWidth: 0,
  },
  workoutHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 4,
  },
  workoutName: {
    flex: 1,
    color: "#FFFFFF",
    fontSize: 14.5,
    fontWeight: "700",
  },
  starsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  workoutMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginBottom: 6,
  },
  workoutDate: {
    color: "#71717A",
    fontSize: 11.5,
    fontWeight: "500",
  },
  commentBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#111115",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#22222B",
    paddingHorizontal: 8,
    paddingVertical: 5,
    marginTop: 2,
  },
  workoutComment: {
    flex: 1,
    color: "#D4D4D8",
    fontSize: 12,
    fontWeight: "500",
    fontStyle: "italic",
  },
  deleteWorkoutBtn: {
    padding: 4,
    marginTop: 2,
  },

  // VISÃO ANUAL
  yearViewContainer: {
    marginBottom: 40,
  },
  yearMonthsGrid: {
    gap: 8,
  },
  yearMonthCard: {
    backgroundColor: CARD_BG,
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: BORDER_COLOR,
  },
  yearMonthName: {
    color: TEXT_WHITE,
    fontSize: 14,
    fontWeight: "700",
    marginBottom: 2,
  },
  yearMonthCount: {
    color: TEXT_MUTED,
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 8,
  },
  yearProgressBar: {
    height: 6,
    borderRadius: 3,
    backgroundColor: CARD_SOFT,
    overflow: "hidden",
  },
  yearProgressFill: {
    height: "100%",
    backgroundColor: ACCENT_RED,
    borderRadius: 3,
  },
});
