import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Alert, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { ChargeComposer } from "@/components/finance/ChargeComposer";
import { ChargeCard, FinanceHero, INNER_BLOCK, RevenueChart } from "@/components/finance/finance-ui";
import { useFinance } from "@/components/finance/use-finance";
import { HomeReveal } from "@/components/home-motion";
import { FilterPills, ListEmpty, TrainerListScreen, useListBrand } from "@/components/trainer-lists/trainer-list-ui";
import { useTrainerDashboard } from "@/components/trainer-lists/use-trainer-dashboard";
import {
  ChargeFilter,
  FinanceCharge,
  PERIODICITY_LABEL,
  chargeStatus,
  chargesForMonth,
  formatBRL,
  monthOf,
  monthSummary,
  revenueHistory,
  shiftMonth,
  toDateKey,
} from "@/services/finance-logic";
import {
  cancelFinanceCharge,
  markChargePaid,
  restoreFinanceCharge,
  undoChargePaid,
} from "@/services/finance-store";
import { syncFinanceReminders } from "@/services/finance-reminders";

export default function TrainerFinanceScreen() {
  const { theme, brand } = useListBrand();
  const { dashboard, loading: loadingDash, refreshing, error: dashError, reload: reloadDash } = useTrainerDashboard();
  const { trainerId, state, loading, error, reload } = useFinance();
  const todayKey = toDateKey(new Date());
  const currentMonth = monthOf(todayKey);
  const [month, setMonth] = useState(currentMonth);
  const [filter, setFilter] = useState<ChargeFilter>("all");
  const [composing, setComposing] = useState<FinanceCharge | null>(null);

  const charges = useMemo(() => state?.charges ?? [], [state]);
  const plans = useMemo(() => state?.plans ?? [], [state]);
  const summary = useMemo(() => monthSummary(charges, month, todayKey), [charges, month, todayKey]);
  const history = useMemo(() => revenueHistory(charges, month, 6), [charges, month]);
  const all = useMemo(() => chargesForMonth(charges, month, "all", todayKey), [charges, month, todayKey]);
  const visible = useMemo(() => chargesForMonth(charges, month, filter, todayKey), [charges, month, filter, todayKey]);

  const students = useMemo(() => dashboard?.students ?? [], [dashboard]);
  const phoneOf = (studentId: string) => {
    const s = students.find((x) => x.id === studentId);
    return s?.whatsapp || s?.phone || plans.find((p) => p.studentId === studentId)?.phone;
  };
  const withoutPlan = students.filter((s) => !plans.some((p) => p.studentId === s.id));

  const count = (k: ChargeFilter) => chargesForMonth(charges, month, k, todayKey).length;
  const settings = state?.settings;

  // Reagenda os lembretes locais do personal sempre que cobranças/ajustes mudam.
  useEffect(() => {
    if (state && trainerId) syncFinanceReminders(trainerId, state.charges, state.settings.reminders);
  }, [state, trainerId]);

  const openPlan = (params: { studentId?: string; planId?: string }) =>
    router.push({ pathname: "/trainer-finance-plan" as never, params });

  const more = (c: FinanceCharge) => {
    const st = chargeStatus(c, todayKey);
    Alert.alert(c.studentName, `${formatBRL(c.amountCents)}`, [
      { text: "Editar plano", onPress: () => openPlan({ planId: c.planId }) },
      st.kind === "cancelled"
        ? { text: "Reativar cobrança", onPress: () => restoreFinanceCharge(trainerId, c.id) }
        : { text: "Cancelar cobrança", style: "destructive", onPress: () => cancelFinanceCharge(trainerId, c.id) },
      { text: "Fechar", style: "cancel" },
    ]);
  };

  return (
    <TrainerListScreen
      title="Financeiro"
      subtitle="Mensalidades dos seus alunos"
      loading={loading || loadingDash}
      loadingLabel="Carregando financeiro..."
      error={dashError || error}
      refreshing={refreshing}
      onRefresh={() => {
        reloadDash(true);
        reload();
      }}
      actions={[
        { icon: "settings-outline", onPress: () => router.push("/trainer-finance-settings" as never), accessibilityLabel: "Ajustes do financeiro" },
      ]}
    >
      <FinanceHero
        summary={summary}
        onPrev={() => setMonth((m) => shiftMonth(m, -1))}
        onNext={() => setMonth((m) => shiftMonth(m, 1))}
        canNext={month < currentMonth}
      />

      {!settings?.pixKey ? (
        <HomeReveal index={1}>
          <TouchableOpacity
            onPress={() => router.push("/trainer-finance-settings" as never)}
            activeOpacity={0.75}
            style={[styles.tip, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
          >
            <View style={[styles.tipIcon, { backgroundColor: `${brand}1F` }]}>
              <Ionicons name="key-outline" size={17} color={brand} />
            </View>
            <Text style={[styles.tipText, { color: theme.textSecondary }]}>Cadastre sua chave Pix para ela ir junto na cobrança.</Text>
            <Ionicons name="chevron-forward" size={16} color={theme.textMuted} />
          </TouchableOpacity>
        </HomeReveal>
      ) : null}

      <View style={styles.pillsWrap}>
        <FilterPills
          options={[
            { id: "all", label: "Todos", count: all.length },
            { id: "overdue", label: "Em atraso", count: count("overdue") },
            { id: "upcoming", label: "A vencer", count: count("upcoming") },
            { id: "paid", label: "Pagos", count: count("paid") },
          ]}
          active={filter}
          onChange={setFilter}
        />
      </View>

      {visible.length === 0 ? (
        <ListEmpty
          title={plans.length ? "Nada por aqui" : "Nenhum plano ainda"}
          text={plans.length ? "Nenhuma cobrança neste filtro e mês." : "Crie o plano de um aluno para gerar as cobranças do mês."}
          icon={plans.length ? "checkmark-done" : "wallet-outline"}
        />
      ) : (
        visible.map((c) => (
          <ChargeCard
            key={c.id}
            charge={c}
            status={chargeStatus(c, todayKey)}
            onCharge={() => setComposing(c)}
            onPay={() => markChargePaid(trainerId, c.id, settings?.defaultMethod ?? "pix")}
            onUndo={() => undoChargePaid(trainerId, c.id)}
            onChangeMethod={(m) => markChargePaid(trainerId, c.id, m, c.paidAt ? new Date(`${c.paidAt}T12:00:00`) : new Date())}
            onMore={() => more(c)}
          />
        ))
      )}

      <RevenueChart points={history} index={3} />

      <HomeReveal index={4}>
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
          <View style={styles.cardHead}>
            <Text style={[styles.cardTitle, { color: theme.text }]}>Planos</Text>
            <TouchableOpacity onPress={() => openPlan({})} activeOpacity={0.75} style={[styles.addBtn, { backgroundColor: `${brand}1F` }]}>
              <Ionicons name="add" size={16} color={brand} />
              <Text style={[styles.addText, { color: brand }]}>Novo</Text>
            </TouchableOpacity>
          </View>
          {plans.map((p) => (
            <TouchableOpacity key={p.id} onPress={() => openPlan({ planId: p.id })} activeOpacity={0.75} style={[styles.planRow, { borderColor: theme.cardBorder }]}>
              <View style={styles.planText}>
                <Text style={[styles.planName, { color: theme.text }]} numberOfLines={1}>
                  {p.studentName}
                </Text>
                <Text style={[styles.planSub, { color: theme.textMuted }]} numberOfLines={1}>
                  {PERIODICITY_LABEL[p.periodicity]} · dia {p.dueDay}
                  {p.status === "paused" ? " · pausado" : ""}
                </Text>
              </View>
              <Text style={[styles.planValue, { color: p.status === "paused" ? theme.textMuted : theme.text }]} numberOfLines={1}>
                {formatBRL(p.amountCents)}
              </Text>
              <Ionicons name="chevron-forward" size={16} color={theme.textMuted} />
            </TouchableOpacity>
          ))}
          {withoutPlan.length ? (
            <Text style={[styles.planSub, styles.noPlanTitle, { color: theme.textMuted }]}>Sem plano ({withoutPlan.length})</Text>
          ) : null}
          {withoutPlan.slice(0, 8).map((s) => (
            <TouchableOpacity key={s.id} onPress={() => openPlan({ studentId: s.id })} activeOpacity={0.75} style={[styles.planRow, { borderColor: theme.cardBorder }]}>
              <Text style={[styles.planName, styles.planText, { color: theme.textSecondary }]} numberOfLines={1}>
                {s.name}
              </Text>
              <Text style={[styles.addText, { color: brand }]}>Criar plano</Text>
            </TouchableOpacity>
          ))}
        </View>
      </HomeReveal>

      <View style={styles.bottom} />

      <ChargeComposer
        charge={composing}
        phone={composing ? phoneOf(composing.studentId) : undefined}
        template={settings?.messageTemplate ?? ""}
        pixKey={settings?.pixKey ?? ""}
        onClose={() => setComposing(null)}
      />
    </TrainerListScreen>
  );
}

const styles = StyleSheet.create({
  tip: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 18, borderWidth: 1, padding: 12, marginTop: 12 },
  tipIcon: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  tipText: { flex: 1, fontSize: 13, fontWeight: "600", lineHeight: 18 },
  pillsWrap: { marginTop: 14, marginBottom: 2 },
  card: { borderRadius: 20, borderWidth: 1, padding: 16, marginTop: 12 },
  cardHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 4 },
  cardTitle: { fontSize: 16, fontWeight: "800" },
  addBtn: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  addText: { fontSize: 13, fontWeight: "800" },
  planRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 12, borderTopWidth: 1 },
  planText: { flex: 1, minWidth: 0 },
  planName: { fontSize: 14.5, fontWeight: "700" },
  planSub: { fontSize: 12.5, fontWeight: "500", marginTop: 2 },
  planValue: { fontSize: 14, fontWeight: "800", maxWidth: "40%" },
  noPlanTitle: { marginTop: 12, marginBottom: 2 },
  bottom: { height: 40, backgroundColor: INNER_BLOCK, opacity: 0 },
});
