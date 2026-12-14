import { router } from "expo-router";
import { useMemo, useState } from "react";

import {
  FilterPills,
  ListCard,
  ListEmpty,
  ListHero,
  ListSearch,
  ListSection,
  TrainerListScreen,
  groupRows,
  normalizeQuery,
} from "@/components/trainer-lists/trainer-list-ui";
import { useTrainerDashboard } from "@/components/trainer-lists/use-trainer-dashboard";
import { daysUntil, formatProfileDate } from "@/services/student-profile-store";

type Period = "expired" | "urgent" | "week" | "later" | "none";
type Filter = "all" | "expired" | "week";

const ORDER: { key: Period; title: string }[] = [
  { key: "expired", title: "Vencidos" },
  { key: "urgent", title: "Vencem em até 3 dias" },
  { key: "week", title: "Vencem em 7 dias" },
  { key: "later", title: "Mais adiante" },
  { key: "none", title: "Sem vencimento" },
];

function periodOf(days: number | null): Period {
  if (days === null) return "none";
  if (days < 0) return "expired";
  if (days <= 3) return "urgent";
  if (days <= 7) return "week";
  return "later";
}

export default function TrainerExpirationsScreen() {
  const { dashboard, loading, refreshing, error, reload } = useTrainerDashboard();
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");

  const rows = useMemo(() => {
    return (dashboard?.students ?? [])
      .map((student) => {
        const days = daysUntil(student.workoutExpirationAt);
        return { student, days, period: periodOf(days) };
      })
      .sort((a, b) => (a.days ?? 9999) - (b.days ?? 9999));
  }, [dashboard]);

  const expired = rows.filter((row) => row.period === "expired").length;
  const inWeek = rows.filter((row) => row.period === "urgent" || row.period === "week").length;

  const q = normalizeQuery(query);
  const visible = rows.filter((row) => {
    if (filter === "expired" && row.period !== "expired") return false;
    if (filter === "week" && row.period !== "urgent" && row.period !== "week") return false;
    return !q || row.student.searchText.includes(q);
  });
  const groups = groupRows(visible, (row) => row.period, ORDER);
  const total = expired + inWeek;

  const openStudent = (studentId: string) => router.push({ pathname: "/profile" as never, params: { studentId } });

  return (
    <TrainerListScreen
      title="Treinos vencidos"
      subtitle="Renove antes do aluno ficar sem treino"
      loading={loading}
      loadingLabel="Carregando vencimentos..."
      error={error}
      refreshing={refreshing}
      onRefresh={() => reload(true)}
      actions={[
        { icon: "list-outline", onPress: () => router.push("/trainer-workout-templates" as never), accessibilityLabel: "Treinos padrões" },
      ]}
    >
      <ListHero
        eyebrow="Prescrição"
        value={total}
        unit={total === 1 ? "treino para renovar" : "treinos para renovar"}
        subtitle={expired ? `${expired} já ${expired === 1 ? "venceu" : "venceram"}. Renove primeiro.` : "Nenhum treino vencido."}
        stats={[
          { label: "Vencidos", value: expired },
          { label: "Em 7 dias", value: inWeek },
          { label: "Alunos", value: rows.length },
        ]}
      />

      <FilterPills<Filter>
        active={filter}
        onChange={setFilter}
        options={[
          { id: "all", label: "Todos", count: rows.length },
          { id: "expired", label: "Vencidos", count: expired },
          { id: "week", label: "Vencem em 7 dias", count: inWeek },
        ]}
      />

      {rows.length > 4 ? <ListSearch value={query} onChange={setQuery} placeholder="Buscar aluno ou treino" /> : null}

      {groups.length ? (
        groups.map((group, index) => (
          <ListSection key={group.key} title={group.title} count={group.items.length} index={index}>
            {group.items.map(({ student, days }) => (
              <ListCard
                key={student.id}
                name={student.name}
                avatar={student.avatar}
                subtitle={`${student.currentWorkoutName || "Sem treino"} · ${formatProfileDate(student.workoutExpirationAt)}`}
                highlightValue={days === null ? "—" : days === 0 ? "Hoje" : String(Math.abs(days))}
                highlightLabel={days === null ? "sem data" : days === 0 ? "vence" : days < 0 ? "dias vencido" : "dias"}
                tone={days === null ? "calm" : days < 0 ? "urgent" : days <= 7 ? "warn" : "calm"}
                primary={{
                  label: days !== null && days < 0 ? "Renovar treino" : "Editar treino",
                  icon: "barbell-outline",
                  onPress: () => openStudent(student.id),
                }}
                onOpen={() => openStudent(student.id)}
              />
            ))}
          </ListSection>
        ))
      ) : (
        <ListEmpty
          title={rows.length ? "Nada neste filtro" : "Todos os treinos em dia"}
          text={rows.length ? "Troque o filtro para ver os outros alunos." : "Nenhum aluno com treino vencido ou perto de vencer."}
        />
      )}
    </TrainerListScreen>
  );
}
