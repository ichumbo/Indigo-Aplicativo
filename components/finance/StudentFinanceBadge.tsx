import { router } from "expo-router";
import { useMemo } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { PAID, WARN } from "@/components/finance/finance-ui";
import { useFinance } from "@/components/finance/use-finance";
import { useListBrand } from "@/components/trainer-lists/trainer-list-ui";
import { formatBRL, studentFinanceState, toDateKey } from "@/services/finance-logic";

/**
 * Status de pagamento do aluno, para plugar depois na ficha / listas do personal.
 *
 * Uso (ainda NÃO plugado em nenhuma tela):
 *   import { StudentFinanceBadge } from "@/components/finance/StudentFinanceBadge";
 *   <StudentFinanceBadge studentId={student.id} />            // pílula compacta
 *   <StudentFinanceBadge studentId={student.id} hideWhenOk />  // só mostra se houver pendência
 *
 * Toque abre /trainer-finance. Lê o AsyncStorage local do personal logado.
 */
export function StudentFinanceBadge({
  studentId,
  hideWhenOk = false,
  showAmount = false,
  onPress,
}: {
  studentId: string;
  hideWhenOk?: boolean;
  showAmount?: boolean;
  onPress?: () => void;
}) {
  const { theme, brand } = useListBrand();
  const { state } = useFinance();

  const info = useMemo(() => {
    if (!state) return null;
    const s = studentFinanceState(studentId, state.plans, state.charges, toDateKey(new Date()));
    const amount = "amountCents" in s && showAmount ? ` · ${formatBRL(s.amountCents)}` : "";
    switch (s.kind) {
      case "none": return { label: "Sem plano", color: theme.textMuted, quiet: true };
      case "paused": return { label: "Plano pausado", color: theme.textMuted, quiet: true };
      case "ok": return { label: "Em dia", color: PAID, quiet: true };
      case "overdue": return { label: `Atrasado ${s.days}d${amount}`, color: brand, quiet: false };
      case "due_today": return { label: `Vence hoje${amount}`, color: WARN, quiet: false };
      case "upcoming": return { label: `Vence em ${s.days}d${amount}`, color: theme.textSecondary, quiet: false };
    }
  }, [state, studentId, showAmount, theme, brand]);

  if (!info || (hideWhenOk && info.quiet)) return null;

  return (
    <TouchableOpacity
      onPress={onPress ?? (() => router.push("/trainer-finance" as never))}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityLabel={`Pagamento: ${info.label}`}
      style={[styles.pill, { backgroundColor: `${info.color}1F` }]}
    >
      <View style={[styles.dot, { backgroundColor: info.color }]} />
      <Text style={[styles.text, { color: info.color }]} numberOfLines={1}>
        {info.label}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, maxWidth: "100%" },
  dot: { width: 6, height: 6, borderRadius: 999 },
  text: { fontSize: 12, fontWeight: "800", flexShrink: 1 },
});

export default StudentFinanceBadge;
