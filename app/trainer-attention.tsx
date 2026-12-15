import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, Linking, StyleSheet, Text, TouchableOpacity, View } from "react-native";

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
  useListBrand,
} from "@/components/trainer-lists/trainer-list-ui";
import { useTrainerDashboard } from "@/components/trainer-lists/use-trainer-dashboard";
import { daysSince, formatProfileDate, getWhatsAppUrl } from "@/services/student-profile-store";
import {
  TrainerHomePending,
  TrainerHomePendingPriority,
  markTrainerHomePendingViewed,
  snoozeTrainerHomePending,
} from "@/services/trainer-home-store";

type ScreenView = "pendencias" | "parados";
type FilterType = "all" | "critical" | "reassessment" | "anamnesis" | "document" | "unviewed";
type IdleFilter = "all" | "7" | "14" | "30";

/** Limite usado pelo dashboard para "ausência recente". */
const IDLE_MIN_DAYS = 5;

const GRAVITY_ORDER = [
  { key: "high", title: "Prioridade alta" },
  { key: "soon", title: "Prazos próximos" },
  { key: "admin", title: "Administrativo" },
  { key: "recent", title: "Recentes" },
];

const IDLE_ORDER = [
  { key: "30", title: "30 dias ou mais" },
  { key: "14", title: "14 a 29 dias" },
  { key: "7", title: "7 a 13 dias" },
  { key: "5", title: "5 a 6 dias" },
];

function gravityOf(priority: TrainerHomePendingPriority) {
  if (priority === "critical" || priority === "expired") return "high";
  return priority;
}

const GRAVITY_SHORT: Record<TrainerHomePendingPriority, string> = {
  critical: "Crítico",
  expired: "Vencido",
  soon: "Prazo",
  recent: "Novo",
  admin: "Admin",
};

function idleBucket(days: number) {
  if (days >= 30) return "30";
  if (days >= 14) return "14";
  if (days >= 7) return "7";
  return "5";
}

export default function TrainerAttentionScreen() {
  const params = useLocalSearchParams<{ view?: string }>();
  const [view, setView] = useState<ScreenView>(params.view === "parados" ? "parados" : "pendencias");
  const { session, dashboard, loading, refreshing, error, reload } = useTrainerDashboard();
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<FilterType>("all");
  const [idleFilter, setIdleFilter] = useState<IdleFilter>("all");

  const pendings = useMemo(() => dashboard?.pendings ?? [], [dashboard]);

  const filteredPendings = useMemo(() => {
    const q = normalizeQuery(query);
    return pendings.filter((item) => {
      if (activeFilter === "critical" && item.priority !== "critical" && item.priority !== "expired") return false;
      if (activeFilter === "reassessment" && item.type !== "Reavaliacao" && !item.title.toLowerCase().includes("reavaliacao")) return false;
      if (activeFilter === "anamnesis" && item.type !== "Anamnese" && !item.title.toLowerCase().includes("anamnese")) return false;
      if (activeFilter === "document" && item.type !== "Documento" && !item.title.toLowerCase().includes("documento")) return false;
      if (activeFilter === "unviewed" && item.viewed) return false;
      if (q) {
        return [item.studentName, item.title, item.detail].some((text) => normalizeQuery(text).includes(q));
      }
      return true;
    });
  }, [pendings, activeFilter, query]);

  const idleRows = useMemo(() => {
    const profiles = new Map((dashboard?.rawProfiles ?? []).map((profile) => [profile.id, profile]));
    return (dashboard?.students ?? [])
      .map((student) => {
        const profile = profiles.get(student.id);
        const lastTrainingAt = profile?.followUp.lastTrainingAt ?? "";
        return { student, lastTrainingAt, days: daysSince(lastTrainingAt) };
      })
      .filter((row): row is typeof row & { days: number } => row.days !== null && row.days >= IDLE_MIN_DAYS)
      .sort((a, b) => b.days - a.days);
  }, [dashboard]);

  const criticalCount = pendings.filter((p) => p.priority === "critical" || p.priority === "expired").length;
  const unviewedCount = pendings.filter((p) => !p.viewed).length;

  const handleOpen = (item: TrainerHomePending) => {
    if (item.route === "/profile" && item.studentId) {
      router.push({ pathname: "/profile" as never, params: { studentId: item.studentId } });
      return;
    }
    router.push(item.route as never);
  };

  const openStudent = (studentId: string) => router.push({ pathname: "/profile" as never, params: { studentId } });

  const handleView = async (item: TrainerHomePending) => {
    if (!session) return;
    setSaving(true);
    try {
      await markTrainerHomePendingViewed(item.id, session.user.id);
      await reload(true);
    } finally {
      setSaving(false);
    }
  };

  const handleSnooze = async (item: TrainerHomePending) => {
    if (!session) return;
    setSaving(true);
    try {
      await snoozeTrainerHomePending(item.id, 3, session.user.id);
      await reload(true);
    } finally {
      setSaving(false);
    }
  };

  const sendMessage = async (name: string, phone: string | undefined, studentId: string) => {
    const firstName = name.split(" ")[0];
    const url = getWhatsAppUrl(phone, `Oi ${firstName}, tudo bem? Senti sua falta nos treinos. Bora retomar essa semana?`);
    if (!url) {
      Alert.alert("Sem WhatsApp", "Este aluno não tem telefone cadastrado. Abrindo o perfil.");
      openStudent(studentId);
      return;
    }
    await Linking.openURL(url).catch(() => openStudent(studentId));
  };

  const isIdle = view === "parados";
  const minIdle = idleFilter === "all" ? IDLE_MIN_DAYS : Number(idleFilter);
  const q = normalizeQuery(query);
  const visibleIdle = idleRows.filter((row) => row.days >= minIdle && (!q || row.student.searchText.includes(q)));
  const idleCount = (min: number) => idleRows.filter((row) => row.days >= min).length;

  const pendingGroups = groupRows(filteredPendings, (item) => gravityOf(item.priority), GRAVITY_ORDER);
  const idleGroups = groupRows(visibleIdle, (row) => idleBucket(row.days), IDLE_ORDER);

  return (
    <TrainerListScreen
      title={isIdle ? "Alunos parados" : "Itens de atenção"}
      subtitle={isIdle ? "Sem treinar há 5 dias ou mais" : `${pendings.length} ${pendings.length === 1 ? "pendência na fila" : "pendências na fila"}`}
      loading={loading}
      loadingLabel="Carregando itens de atenção..."
      error={error}
      refreshing={refreshing}
      onRefresh={() => reload(true)}
    >
      <ViewSwitch
        value={view}
        onChange={(next) => {
          setView(next);
          setQuery("");
        }}
        pendingCount={pendings.length}
        idleCount={idleRows.length}
      />

      {isIdle ? (
        <>
          <ListHero
            eyebrow="Retenção"
            value={idleRows.length}
            unit={idleRows.length === 1 ? "aluno parado" : "alunos parados"}
            subtitle={idleCount(14) ? `${idleCount(14)} há 14 dias ou mais. Chame esses primeiro.` : "Ninguém sumido há muito tempo."}
            stats={[
              { label: "7+ dias", value: idleCount(7) },
              { label: "14+ dias", value: idleCount(14) },
              { label: "30+ dias", value: idleCount(30) },
            ]}
          />
          <FilterPills<IdleFilter>
            active={idleFilter}
            onChange={setIdleFilter}
            options={[
              { id: "all", label: "Todos", count: idleRows.length },
              { id: "7", label: "7+ dias", count: idleCount(7) },
              { id: "14", label: "14+ dias", count: idleCount(14) },
              { id: "30", label: "30+ dias", count: idleCount(30) },
            ]}
          />
          {idleRows.length > 4 ? <ListSearch value={query} onChange={setQuery} placeholder="Buscar aluno" /> : null}
          {idleGroups.length ? (
            idleGroups.map((group, index) => (
              <ListSection key={group.key} title={group.title} count={group.items.length} index={index}>
                {group.items.map(({ student, days, lastTrainingAt }) => (
                  <ListCard
                    key={student.id}
                    name={student.name}
                    avatar={student.avatar}
                    subtitle={`Último treino ${formatProfileDate(lastTrainingAt)} · ${student.adherencePercent}% aderência`}
                    highlightValue={String(days)}
                    highlightLabel="dias parado"
                    tone={days >= 14 ? "urgent" : days >= 7 ? "warn" : "calm"}
                    primary={{
                      label: "Mandar mensagem",
                      icon: "logo-whatsapp",
                      onPress: () => void sendMessage(student.name, student.whatsapp || student.phone, student.id),
                    }}
                    onOpen={() => openStudent(student.id)}
                  />
                ))}
              </ListSection>
            ))
          ) : (
            <ListEmpty
              title={idleRows.length ? "Nada neste filtro" : "Todo mundo treinando"}
              text={idleRows.length ? "Troque o filtro para ver os outros alunos." : "Nenhum aluno está há 5 dias ou mais sem treinar."}
            />
          )}
        </>
      ) : (
        <>
          <ListHero
            eyebrow="Fila de atenção"
            value={pendings.length}
            unit={pendings.length === 1 ? "pendência" : "pendências"}
            subtitle={criticalCount ? `${criticalCount} com prioridade alta.` : "Nenhuma urgência, só acompanhamento."}
            stats={[
              { label: "Críticos", value: criticalCount },
              { label: "Não vistos", value: unviewedCount },
              { label: "Total", value: pendings.length },
            ]}
          />
          <FilterPills<FilterType>
            active={activeFilter}
            onChange={setActiveFilter}
            options={[
              { id: "all", label: "Todos", count: pendings.length },
              { id: "critical", label: "Críticos", count: criticalCount },
              { id: "unviewed", label: "Não vistos", count: unviewedCount },
              { id: "reassessment", label: "Reavaliações" },
              { id: "anamnesis", label: "Anamneses" },
              { id: "document", label: "Documentos" },
            ]}
          />
          {pendings.length > 4 ? <ListSearch value={query} onChange={setQuery} placeholder="Buscar por aluno, tipo ou motivo" /> : null}
          {pendingGroups.length ? (
            pendingGroups.map((group, index) => (
              <ListSection key={group.key} title={group.title} count={group.items.length} index={index}>
                {group.items.map((item) => (
                  <ListCard
                    key={item.id}
                    name={item.studentName}
                    avatar={item.studentAvatar}
                    subtitle={item.type}
                    detail={`${item.title}. ${item.detail}`}
                    highlightValue={GRAVITY_SHORT[item.priority]}
                    highlightLabel={item.viewed ? "visto" : "prioridade"}
                    tone={gravityOf(item.priority) === "high" ? "urgent" : item.priority === "soon" ? "warn" : "calm"}
                    dimmed={item.viewed}
                    primary={{ label: item.actionLabel || "Abrir", icon: "arrow-forward", onPress: () => handleOpen(item) }}
                    secondary={[
                      {
                        label: "Visto",
                        icon: item.viewed ? "checkmark-done" : "checkmark",
                        onPress: () => void handleView(item),
                        disabled: saving || item.viewed,
                        done: item.viewed,
                      },
                      { label: "Adiar 3 dias", icon: "time-outline", onPress: () => void handleSnooze(item), disabled: saving },
                    ]}
                    onOpen={() => (item.studentId ? openStudent(item.studentId) : handleOpen(item))}
                  />
                ))}
              </ListSection>
            ))
          ) : (
            <ListEmpty
              title="Tudo em dia!"
              text={pendings.length ? "Nenhum item para os filtros selecionados." : "Nenhum item de atenção pendente. Bom momento para planejar."}
            />
          )}
        </>
      )}
    </TrainerListScreen>
  );
}

function ViewSwitch({
  value,
  onChange,
  pendingCount,
  idleCount,
}: {
  value: ScreenView;
  onChange: (next: ScreenView) => void;
  pendingCount: number;
  idleCount: number;
}) {
  const { theme, brand } = useListBrand();
  const options: { id: ScreenView; label: string; count: number }[] = [
    { id: "pendencias", label: "Pendências", count: pendingCount },
    { id: "parados", label: "Alunos parados", count: idleCount },
  ];
  return (
    <View style={[switchStyles.wrap, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
      {options.map((option) => {
        const selected = option.id === value;
        return (
          <TouchableOpacity
            key={option.id}
            style={[switchStyles.item, selected && { backgroundColor: brand }]}
            onPress={() => onChange(option.id)}
            activeOpacity={0.75}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
          >
            <Text style={[switchStyles.text, { color: selected ? "#FFFFFF" : theme.textSecondary }]} numberOfLines={1}>
              {option.label} · {option.count}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const switchStyles = StyleSheet.create({
  wrap: { flexDirection: "row", borderRadius: 999, borderWidth: 1, padding: 4, gap: 4 },
  item: { flex: 1, minWidth: 0, height: 38, borderRadius: 999, alignItems: "center", justifyContent: "center", paddingHorizontal: 10 },
  text: { fontSize: 13, fontWeight: "800" },
});
