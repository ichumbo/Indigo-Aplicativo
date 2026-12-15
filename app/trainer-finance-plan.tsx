import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Alert, Platform, StyleSheet, Text, View } from "react-native";

import { ActionButton, ChoicePills, Field, FinanceSection } from "@/components/finance/finance-ui";
import { useFinance } from "@/components/finance/use-finance";
import { TrainerListScreen, useListBrand } from "@/components/trainer-lists/trainer-list-ui";
import { useTrainerDashboard } from "@/components/trainer-lists/use-trainer-dashboard";
import {
  PERIODICITY_LABEL,
  Periodicity,
  PlanStatus,
  formatBRL,
  formatDateBR,
  isRecurring,
  isValidDateKey,
  parseBRL,
  toDateKey,
} from "@/services/finance-logic";
import { removePlan, savePlan } from "@/services/finance-store";

/** "14/12/2026" ou "2026-12-14" → "2026-12-14" */
function toKey(input: string): string {
  const v = input.trim();
  const br = v.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return br ? `${br[3]}-${br[2]}-${br[1]}` : v;
}

export default function TrainerFinancePlanScreen() {
  const { theme } = useListBrand();
  const params = useLocalSearchParams<{ studentId?: string; planId?: string }>();
  const { dashboard, loading: loadingDash, error: dashError } = useTrainerDashboard();
  const { trainerId, state, loading } = useFinance();
  const existing = useMemo(
    () => state?.plans.find((p) => (params.planId ? p.id === params.planId : params.studentId ? p.studentId === params.studentId : false)),
    [state, params.planId, params.studentId],
  );

  const [studentId, setStudentId] = useState(params.studentId ?? "");
  const [amount, setAmount] = useState("");
  const [dueDay, setDueDay] = useState("10");
  const [periodicity, setPeriodicity] = useState<Periodicity>("monthly");
  const [start, setStart] = useState(formatDateBR(toDateKey(new Date())));
  const [status, setStatus] = useState<PlanStatus>("active");
  const [lessons, setLessons] = useState("");
  const [err, setErr] = useState("");
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    if (!existing || hydrated) return;
    setStudentId(existing.studentId);
    setAmount(formatBRL(existing.amountCents).replace("R$ ", ""));
    setDueDay(String(existing.dueDay));
    setPeriodicity(existing.periodicity);
    setStart(formatDateBR(existing.startDate));
    setStatus(existing.status);
    setLessons(existing.lessons ? String(existing.lessons) : "");
    setHydrated(true);
  }, [existing, hydrated]);

  const students = dashboard?.students ?? [];
  const student = students.find((s) => s.id === studentId);
  const candidates = students.filter((s) => s.id === studentId || !state?.plans.some((p) => p.studentId === s.id));

  const save = async () => {
    const cents = parseBRL(amount);
    const day = Number(dueDay);
    const startKey = toKey(start);
    const name = student?.name ?? existing?.studentName;
    if (!studentId || !name) return setErr("Escolha o aluno.");
    if (!cents || cents <= 0) return setErr("Informe um valor válido. Ex.: 250,00");
    if (isRecurring(periodicity) && !(Number.isInteger(day) && day >= 1 && day <= 31)) return setErr("Dia de vencimento entre 1 e 31.");
    if (!isValidDateKey(startKey)) return setErr("Data de início inválida. Use dd/mm/aaaa.");
    setErr("");
    await savePlan(trainerId, {
      id: existing?.id,
      studentId,
      studentName: name,
      phone: student?.whatsapp || student?.phone || existing?.phone,
      amountCents: cents,
      dueDay: isRecurring(periodicity) ? day : Number(startKey.slice(8, 10)),
      periodicity,
      startDate: startKey,
      status,
      lessons: periodicity === "package" && Number(lessons) > 0 ? Number(lessons) : undefined,
    });
    router.back();
  };

  const remove = () => {
    if (!existing) return;
    const go = async () => {
      await removePlan(trainerId, existing.id);
      router.back();
    };
    if (Platform.OS === "web") return void go();
    Alert.alert("Excluir plano?", "Cobranças em aberto deste plano somem. Pagamentos já recebidos ficam no histórico.", [
      { text: "Voltar", style: "cancel" },
      { text: "Excluir", style: "destructive", onPress: go },
    ]);
  };

  return (
    <TrainerListScreen
      title={existing ? "Editar plano" : "Novo plano"}
      subtitle={student?.name ?? existing?.studentName ?? "Mensalidade do aluno"}
      loading={loading || loadingDash}
      loadingLabel="Carregando..."
      error={dashError}
      refreshing={false}
      onRefresh={() => undefined}
    >
      {!existing ? (
        <FinanceSection title="Aluno" index={0}>
          {candidates.length ? (
            <ChoicePills options={candidates.map((s) => ({ id: s.id, label: s.name }))} value={studentId} onChange={setStudentId} />
          ) : (
            <Text style={[styles.empty, { color: theme.textMuted }]}>Todos os alunos já têm plano.</Text>
          )}
        </FinanceSection>
      ) : null}

      <FinanceSection title="Cobrança" index={1}>
        <ChoicePills
          options={(Object.keys(PERIODICITY_LABEL) as Periodicity[]).map((id) => ({ id, label: PERIODICITY_LABEL[id] }))}
          value={periodicity}
          onChange={setPeriodicity}
        />
        <Field label="Valor (R$)" value={amount} onChangeText={setAmount} placeholder="250,00" keyboardType="decimal-pad" />
        {periodicity === "package" ? (
          <Field label="Quantidade de aulas" value={lessons} onChangeText={setLessons} placeholder="10" keyboardType="number-pad" />
        ) : null}
        <View style={styles.row}>
          {isRecurring(periodicity) ? (
            <View style={styles.col}>
              <Field label="Dia do vencimento" value={dueDay} onChangeText={setDueDay} keyboardType="number-pad" maxLength={2} />
            </View>
          ) : null}
          <View style={styles.col}>
            <Field label={isRecurring(periodicity) ? "Início" : "Vencimento"} value={start} onChangeText={setStart} placeholder="dd/mm/aaaa" maxLength={10} />
          </View>
        </View>
        {isRecurring(periodicity) && Number(dueDay) > 28 ? (
          <Text style={[styles.hint, { color: theme.textMuted }]}>Em meses mais curtos, vence no último dia do mês.</Text>
        ) : null}
      </FinanceSection>

      <FinanceSection title="Situação" subtitle="Pausado não gera novas cobranças." index={2}>
        <ChoicePills options={[{ id: "active", label: "Ativo" }, { id: "paused", label: "Pausado" }]} value={status} onChange={(v) => setStatus(v as PlanStatus)} />
      </FinanceSection>

      {err ? <Text style={[styles.err, { color: theme.text }]}>{err}</Text> : null}
      <View style={styles.actions}>
        {existing ? <ActionButton label="Excluir" icon="trash-outline" onPress={remove} variant="ghost" /> : null}
        <ActionButton label="Salvar plano" icon="checkmark" onPress={save} variant="solid" />
      </View>
    </TrainerListScreen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 10 },
  col: { flex: 1, minWidth: 0 },
  hint: { fontSize: 12, fontWeight: "500" },
  empty: { fontSize: 13, fontWeight: "500" },
  err: { fontSize: 13, fontWeight: "700", marginTop: 12, textAlign: "center" },
  actions: { flexDirection: "row", gap: 10, marginTop: 16, marginBottom: 40 },
});
