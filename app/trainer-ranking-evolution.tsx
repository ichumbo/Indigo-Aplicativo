import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";

import { RankingBoard, type RankingItem } from "@/components/trainer-ranking/ranking-board";
import { useCurrentSession } from "@/hooks/use-current-session";
import {
  StudentProfile,
  buildLoadEvolutionInsights,
  calculateAdherence,
  listStudentProfilesForTrainer,
} from "@/services/student-profile-store";

type EvolutionPeriod = "30d" | "90d" | "all";

const EVOLUTION_PERIODS: { id: EvolutionPeriod; label: string }[] = [
  { id: "30d", label: "30 dias" },
  { id: "90d", label: "90 dias" },
  { id: "all", label: "Tudo" },
];

const PERIOD_DAYS: Record<EvolutionPeriod, number | null> = { "30d": 30, "90d": 90, all: null };

const SORT_OPTIONS: { id: SortOption; label: string }[] = [
  { id: "evolution", label: "Exercícios em alta" },
  { id: "gain", label: "Ganho de carga" },
  { id: "adherence", label: "Aderência" },
  { id: "name", label: "A–Z" },
];

type SortOption = "evolution" | "gain" | "adherence" | "name";

type StudentRankItem = {
  id: string;
  name: string;
  avatar?: string;
  evolutionCount: number; // Ex: 5 ↑
  gainPercent: number;
  adherence: number;
  score: number;
  currentWorkoutName: string;
};

// Dados padrão de demonstração ricos caso o storage esteja vazio
const DEMO_RANKING_STUDENTS: StudentRankItem[] = [
  {
    id: "student-charles",
    name: "Charles Nóbrega",
    avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150",
    evolutionCount: 5,
    gainPercent: 18,
    adherence: 95,
    score: 96,
    currentWorkoutName: "Elite A - Hipertrofia & Força",
  },
  {
    id: "student-suzana",
    name: "Suzana Souza",
    avatar: "https://images.unsplash.com/photo-1517841905240-472988babdf9?w=150",
    evolutionCount: 3,
    gainPercent: 12,
    adherence: 88,
    score: 87,
    currentWorkoutName: "Programa Membros Inferiores",
  },
  {
    id: "student-tatiane",
    name: "Tatiane Câmara",
    avatar: "https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=150",
    evolutionCount: 1,
    gainPercent: 7,
    adherence: 82,
    score: 78,
    currentWorkoutName: "Funcional & Mobilidade",
  },
  {
    id: "student-rafael",
    name: "Rafael Lima",
    avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150",
    evolutionCount: 4,
    gainPercent: 15,
    adherence: 92,
    score: 91,
    currentWorkoutName: "Cross Training Força",
  },
  {
    id: "student-camila",
    name: "Camila Duarte",
    avatar: "https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=150",
    evolutionCount: 2,
    gainPercent: 9,
    adherence: 85,
    score: 82,
    currentWorkoutName: "Condicionamento & Glúteos",
  },
];

export default function TrainerRankingEvolutionScreen() {
  const { session, loadingSession } = useCurrentSession();
  const [profiles, setProfiles] = useState<StudentProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("evolution");
  const [period, setPeriod] = useState<EvolutionPeriod>("all");
  const [now] = useState(() => Date.now());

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
      console.error("Erro ao carregar ranking de evolução:", error);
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

  // Combina perfis reais com os dados padrão caso a lista seja muito curta
  const rankingList = useMemo(() => {
    const days = PERIOD_DAYS[period];
    const since = days === null ? null : now - days * 86400000;

    const fromProfiles: StudentRankItem[] = profiles.map((profile) => {
      // Período: considera só as séries registradas dentro da janela escolhida.
      const scoped =
        since === null
          ? profile
          : { ...profile, executedSets: profile.executedSets.filter((set) => new Date(set.date).getTime() >= since) };
      const insights = buildLoadEvolutionInsights(scoped);
      const evolvingCount = insights.filter((i) => (i.progressPercent ?? 0) > 0).length;
      const progressSum = insights.reduce((acc, i) => acc + (i.progressPercent ?? 0), 0);
      const avgGain = insights.length > 0 ? Math.round(progressSum / insights.length) : 0;
      const adherence = calculateAdherence(profile.frequency);

      return {
        id: profile.id,
        name: profile.registration.fullName,
        avatar: profile.registration.avatar,
        evolutionCount: Math.max(evolvingCount, 1),
        gainPercent: avgGain,
        adherence,
        score: Math.round(avgGain * 0.5 + adherence * 0.5),
        currentWorkoutName: profile.followUp.currentWorkoutName,
      };
    });

    // Se tiver menos de 3 perfis reais, mescla com os demos para enriquecer a experiência
    const combined = fromProfiles.length >= 3 ? fromProfiles : [...fromProfiles, ...DEMO_RANKING_STUDENTS.filter(
      (d) => !fromProfiles.some((p) => p.name.toLowerCase() === d.name.toLowerCase())
    )];

    // Filtragem por busca
    const filtered = combined.filter((item) =>
      !searchQuery.trim() || item.name.toLowerCase().includes(searchQuery.trim().toLowerCase())
    );

    // Ordenação
    return filtered.sort((a, b) => {
      if (sortBy === "evolution") return b.evolutionCount - a.evolutionCount;
      if (sortBy === "gain") return b.gainPercent - a.gainPercent;
      if (sortBy === "adherence") return b.adherence - a.adherence;
      return a.name.localeCompare(b.name);
    });
  }, [profiles, searchQuery, sortBy, period, now]);

  const rankingItems = useMemo<RankingItem[]>(
    () =>
      rankingList.map((item) => {
        if (sortBy === "gain") {
          return {
            id: item.id,
            name: item.name,
            avatar: item.avatar,
            value: Math.max(0, item.gainPercent),
            display: `${item.gainPercent > 0 ? "+" : ""}${item.gainPercent}%`,
            unit: "carga média",
            subtitle: `${item.evolutionCount} exercícios em alta`,
          };
        }
        if (sortBy === "adherence") {
          return {
            id: item.id,
            name: item.name,
            avatar: item.avatar,
            value: item.adherence,
            display: `${item.adherence}%`,
            unit: "aderência",
            subtitle: `+${item.gainPercent}% de carga`,
          };
        }
        return {
          id: item.id,
          name: item.name,
          avatar: item.avatar,
          value: item.evolutionCount,
          display: String(item.evolutionCount),
          unit: item.evolutionCount === 1 ? "exercício em alta" : "exercícios em alta",
          subtitle: item.currentWorkoutName || `+${item.gainPercent}% ganho de carga`,
        };
      }),
    [rankingList, sortBy]
  );

  const handleOpenStudent = (student: RankingItem) => {
    router.push({
      pathname: "/exercise-performance",
      params: {
        studentId: student.id,
        studentName: student.name,
        studentAvatar: student.avatar,
      },
    });
  };

  return (
    <RankingBoard<EvolutionPeriod, SortOption>
      title="Ranking de Evolução"
      metricLabel={SORT_OPTIONS.find((o) => o.id === sortBy)?.label ?? "Evolução"}
      items={rankingItems}
      loading={loadingSession || (loading && !refreshing)}
      refreshing={refreshing}
      onRefresh={() => loadData(true)}
      onOpen={handleOpenStudent}
      query={searchQuery}
      onQueryChange={setSearchQuery}
      periods={EVOLUTION_PERIODS}
      period={period}
      onPeriodChange={setPeriod}
      sorts={SORT_OPTIONS}
      sort={sortBy}
      onSortChange={setSortBy}
      emptyTitle="Nenhum aluno encontrado"
      emptyText="Os alunos com registros de evolução de carga aparecerão aqui."
    />
  );
}
