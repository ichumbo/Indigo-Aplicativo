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
import { listAssessmentsForTrainer } from "@/services/assessment-store";
import { daysUntil, formatProfileDate } from "@/services/student-profile-store";

type Period = "late" | "week" | "next" | "none";
type Filter = "all" | Period;

const ORDER: { key: Period; title: string }[] = [
  { key: "late", title: "Atrasadas" },
  { key: "week", title: "Esta semana" },
  { key: "next", title: "Próximas" },
  { key: "none", title: "Sem data definida" },
];

function periodOf(days: number | null): Period {
  if (days === null) return "none";
  if (days < 0) return "late";
  if (days <= 7) return "week";
  return "next";
}

async function loadAssessmentCounts(trainerId: string) {
  const assessments = await listAssessmentsForTrainer(trainerId);
  const counts = new Map<string, number>();
  for (const item of assessments) counts.set(item.studentId, (counts.get(item.studentId) ?? 0) + 1);
  return counts;
}

export default function TrainerReassessmentsScreen() {
  const { dashboard, extra: counts, loading, refreshing, error, reload } = useTrainerDashboard(loadAssessmentCounts);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");

  const rows = useMemo(() => {
    return (dashboard?.students ?? [])
      .map((student) => {
        const days = daysUntil(student.nextAssessmentAt);
        return { student, days, period: periodOf(days), count: counts?.get(student.id) ?? 0 };
      })
      .sort((a, b) => (a.days ?? 9999) - (b.days ?? 9999));
  }, [dashboard, counts]);

  const tally = useMemo(() => {
    const result: Record<Period, number> = { late: 0, week: 0, next: 0, none: 0 };
    for (const row of rows) result[row.period] += 1;
    return result;
  }, [rows]);

  const q = normalizeQuery(query);
  const visible = rows.filter((row) => (filter === "all" || row.period === filter) && (!q || row.student.searchText.includes(q)));
  const groups = groupRows(visible, (row) => row.period, ORDER);
  const toDo = tally.late + tally.week;

  const openStudent = (studentId: string) => router.push({ pathname: "/profile" as never, params: { studentId } });
  const newAssessment = () => router.push("/assessment-editor" as never);

  return (
    <TrainerListScreen
      title="Reavaliações"
      subtitle="Atrasadas, da semana e próximas"
      loading={loading}
      loadingLabel="Carregando reavaliações..."
      error={error}
      refreshing={refreshing}
      onRefresh={() => reload(true)}
      actions={[
        { icon: "calendar-outline", onPress: () => router.push("/trainer-agenda" as never), accessibilityLabel: "Abrir agenda" },
        { icon: "add", onPress: newAssessment, accessibilityLabel: "Nova reavaliação", isPrimary: true },
      ]}
    >
      <ListHero
        eyebrow="Agenda clínica"
        value={toDo}
        unit={toDo === 1 ? "reavaliação a fazer" : "reavaliações a fazer"}
        subtitle={tally.late ? `${tally.late} ${tally.late === 1 ? "atrasada" : "atrasadas"}, comece por elas.` : "Nenhuma atrasada. Agenda em dia."}
        stats={[
          { label: "Atrasadas", value: tally.late },
          { label: "Esta semana", value: tally.week },
          { label: "Próximas", value: tally.next },
        ]}
      />

      <FilterPills<Filter>
        active={filter}
        onChange={setFilter}
        options={[
          { id: "all", label: "Todas", count: rows.length },
          { id: "late", label: "Atrasadas", count: tally.late },
          { id: "week", label: "Esta semana", count: tally.week },
          { id: "next", label: "Próximas", count: tally.next },
        ]}
      />

      {rows.length > 4 ? <ListSearch value={query} onChange={setQuery} placeholder="Buscar aluno" /> : null}

      {groups.length ? (
        groups.map((group, index) => (
          <ListSection key={group.key} title={group.title} count={group.items.length} index={index}>
            {group.items.map(({ student, days, count }) => (
              <ListCard
                key={student.id}
                name={student.name}
                avatar={student.avatar}
                subtitle={
                  student.nextAssessmentAt
                    ? `${formatProfileDate(student.nextAssessmentAt)} · ${count} no histórico`
                    : `${count} ${count === 1 ? "avaliação" : "avaliações"} no histórico`
                }
                highlightValue={days === null ? "—" : days === 0 ? "Hoje" : String(Math.abs(days))}
                highlightLabel={days === null ? "sem data" : days === 0 ? "vence" : days < 0 ? "dias atraso" : "dias"}
                tone={days === null ? "calm" : days < 0 ? "urgent" : days <= 7 ? "warn" : "calm"}
                primary={{ label: "Nova avaliação", icon: "clipboard-outline", onPress: newAssessment }}
                onOpen={() => openStudent(student.id)}
              />
            ))}
          </ListSection>
        ))
      ) : (
        <ListEmpty
          title={rows.length ? "Nada neste filtro" : "Nenhuma reavaliação pendente"}
          text={rows.length ? "Troque o filtro para ver os outros alunos." : "Quando um aluno tiver reavaliação marcada, ela aparece aqui."}
        />
      )}
    </TrainerListScreen>
  );
}
