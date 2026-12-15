import { Ionicons } from "@expo/vector-icons";
import { ReactNode } from "react";
import { StyleSheet, Text, TextInput, TextInputProps, TouchableOpacity, View } from "react-native";

import { HomeReveal } from "@/components/home-motion";
import { useListBrand } from "@/components/trainer-lists/trainer-list-ui";
import {
  ChargeStatus,
  FinanceCharge,
  METHOD_LABEL,
  MonthKey,
  MonthSummary,
  PaymentMethod,
  RevenuePoint,
  formatBRL,
  formatDateBR,
  monthLabel,
  statusLabel,
} from "@/services/finance-logic";

type IconName = keyof typeof Ionicons.glyphMap;

export const INNER_BLOCK = "#0E0E0E";
export const PAID = "#22C55E";
export const WARN = "#F59E0B";

/* ------------------------------------------------------------------ */
/* Hero                                                               */
/* ------------------------------------------------------------------ */

export function FinanceHero({ summary, onPrev, onNext, canNext }: { summary: MonthSummary; onPrev: () => void; onNext: () => void; canNext: boolean }) {
  const { brand } = useListBrand();
  return (
    <HomeReveal index={0}>
      <View style={[styles.hero, { backgroundColor: brand }]}>
        <View style={styles.monthRow}>
          <TouchableOpacity onPress={onPrev} activeOpacity={0.75} style={styles.monthBtn} accessibilityLabel="Mês anterior">
            <Ionicons name="chevron-back" size={18} color="#FFFFFF" />
          </TouchableOpacity>
          <Text style={styles.monthText} numberOfLines={1}>
            {monthLabel(summary.month, true)}
          </Text>
          <TouchableOpacity
            onPress={onNext}
            disabled={!canNext}
            activeOpacity={0.75}
            style={[styles.monthBtn, !canNext && styles.monthBtnOff]}
            accessibilityLabel="Próximo mês"
          >
            <Ionicons name="chevron-forward" size={18} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
        <Text style={styles.heroEyebrow}>RECEBIDO NO MÊS</Text>
        <Text style={styles.heroNumber} numberOfLines={1} adjustsFontSizeToFit>
          {formatBRL(summary.receivedCents)}
        </Text>
        <View style={styles.heroStats}>
          <View style={styles.heroStat}>
            <Text style={styles.heroStatValue} numberOfLines={1} adjustsFontSizeToFit>
              {formatBRL(summary.expectedCents)}
            </Text>
            <Text style={styles.heroStatLabel} numberOfLines={1}>
              Previsto
            </Text>
          </View>
          <View style={styles.heroStat}>
            <Text style={[styles.heroStatValue, summary.overdueCents === 0 && styles.heroStatMuted]} numberOfLines={1} adjustsFontSizeToFit>
              {formatBRL(summary.overdueCents)}
            </Text>
            <Text style={styles.heroStatLabel} numberOfLines={1}>
              Em atraso{summary.overdueCount ? ` · ${summary.overdueCount}` : ""}
            </Text>
          </View>
        </View>
      </View>
    </HomeReveal>
  );
}

/* ------------------------------------------------------------------ */
/* Gráfico 6 meses (barras horizontais de 6px, largura relativa)      */
/* ------------------------------------------------------------------ */

export function RevenueChart({ points, index = 2 }: { points: RevenuePoint[]; index?: number }) {
  const { theme, brand } = useListBrand();
  return (
    <HomeReveal index={index}>
      <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
        <Text style={[styles.cardTitle, { color: theme.text }]}>Faturamento</Text>
        <Text style={[styles.cardSub, { color: theme.textMuted }]}>Recebido nos últimos 6 meses</Text>
        <View style={styles.chart}>
          {points.map((p, i) => {
            const last = i === points.length - 1;
            return (
              <View key={p.month} style={styles.chartRow}>
                <Text style={[styles.chartLabel, { color: last ? theme.text : theme.textMuted }]}>{p.label}</Text>
                <View style={[styles.chartTrack, { backgroundColor: INNER_BLOCK }]}>
                  {p.receivedCents > 0 ? (
                    <View style={[styles.chartBar, { width: `${Math.max(4, p.ratio * 100)}%`, backgroundColor: last ? brand : `${brand}80` }]} />
                  ) : null}
                </View>
                <Text style={[styles.chartValue, { color: last ? theme.text : theme.textSecondary }]} numberOfLines={1}>
                  {formatBRL(p.receivedCents)}
                </Text>
              </View>
            );
          })}
        </View>
      </View>
    </HomeReveal>
  );
}

/* ------------------------------------------------------------------ */
/* Cartão de cobrança                                                 */
/* ------------------------------------------------------------------ */

export function statusColor(status: ChargeStatus, brand: string, muted: string) {
  switch (status.kind) {
    case "overdue": return brand;
    case "due_today": return WARN;
    case "paid": return PAID;
    case "cancelled": return muted;
    default: return muted;
  }
}

export function ChargeCard({
  charge,
  status,
  onCharge,
  onPay,
  onUndo,
  onMore,
  onChangeMethod,
}: {
  charge: FinanceCharge;
  status: ChargeStatus;
  onCharge: () => void;
  onPay: () => void;
  onUndo: () => void;
  onMore: () => void;
  onChangeMethod: (m: PaymentMethod) => void;
}) {
  const { theme, brand } = useListBrand();
  const color = statusColor(status, brand, theme.textSecondary);
  const paid = status.kind === "paid";
  const cancelled = status.kind === "cancelled";

  return (
    <View style={[styles.card, styles.chargeCard, { backgroundColor: theme.card, borderColor: theme.cardBorder }, cancelled && styles.dimmed]}>
      <View style={styles.chargeTop}>
        <View style={[styles.icon, { backgroundColor: `${color}1F` }]}>
          <Ionicons name={paid ? "checkmark" : cancelled ? "close" : status.kind === "overdue" ? "alert" : "time-outline"} size={17} color={color} />
        </View>
        <View style={styles.chargeText}>
          <Text style={[styles.chargeName, { color: theme.text }]} numberOfLines={1}>
            {charge.studentName}
          </Text>
          <Text style={[styles.chargeSub, { color: theme.textMuted }]} numberOfLines={1}>
            Vencimento {formatDateBR(charge.dueDate)}
          </Text>
        </View>
        <View style={styles.chargeRight}>
          <Text style={[styles.chargeValue, { color: theme.text }, cancelled && styles.strike]} numberOfLines={1}>
            {formatBRL(charge.amountCents)}
          </Text>
          <TouchableOpacity onPress={onMore} activeOpacity={0.75} hitSlop={10} accessibilityLabel={`Mais opções de ${charge.studentName}`}>
            <Ionicons name="ellipsis-horizontal" size={18} color={theme.textMuted} />
          </TouchableOpacity>
        </View>
      </View>

      <View style={[styles.statusPill, { backgroundColor: `${color}1F` }]}>
        <Text style={[styles.statusText, { color }]} numberOfLines={1}>
          {statusLabel(status)}
        </Text>
      </View>

      {paid ? (
        <View style={styles.methodRow}>
          {(Object.keys(METHOD_LABEL) as PaymentMethod[]).map((m) => {
            const on = status.method === m;
            return (
              <TouchableOpacity
                key={m}
                onPress={() => onChangeMethod(m)}
                activeOpacity={0.75}
                style={[styles.methodPill, on ? { backgroundColor: `${PAID}1F`, borderColor: PAID } : { borderColor: theme.cardBorder }]}
              >
                <Text style={[styles.methodText, { color: on ? PAID : theme.textSecondary }]} numberOfLines={1}>
                  {METHOD_LABEL[m]}
                </Text>
              </TouchableOpacity>
            );
          })}
          <TouchableOpacity onPress={onUndo} activeOpacity={0.75} style={styles.undo} accessibilityLabel="Desfazer pagamento">
            <Ionicons name="arrow-undo-outline" size={15} color={theme.textMuted} />
            <Text style={[styles.undoText, { color: theme.textMuted }]}>Desfazer</Text>
          </TouchableOpacity>
        </View>
      ) : cancelled ? null : (
        <View style={styles.actions}>
          <ActionButton label="Cobrar" icon="logo-whatsapp" onPress={onCharge} variant="ghost" />
          <ActionButton label="Marcar pago" icon="checkmark-circle-outline" onPress={onPay} variant="solid" />
        </View>
      )}
    </View>
  );
}

export function ActionButton({ label, icon, onPress, variant, disabled }: { label: string; icon?: IconName; onPress: () => void; variant: "solid" | "ghost"; disabled?: boolean }) {
  const { theme, brand } = useListBrand();
  const solid = variant === "solid";
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.75}
      accessibilityRole="button"
      style={[
        styles.action,
        solid ? { backgroundColor: brand, borderColor: brand } : { backgroundColor: INNER_BLOCK, borderColor: theme.cardBorder },
        disabled && styles.dimmed,
      ]}
    >
      {icon ? <Ionicons name={icon} size={16} color={solid ? "#FFFFFF" : theme.text} /> : null}
      <Text style={[styles.actionText, { color: solid ? "#FFFFFF" : theme.text }]} numberOfLines={1}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

/* ------------------------------------------------------------------ */
/* Formulário                                                         */
/* ------------------------------------------------------------------ */

export function FinanceSection({ title, subtitle, index = 0, children }: { title: string; subtitle?: string; index?: number; children: ReactNode }) {
  const { theme } = useListBrand();
  return (
    <HomeReveal index={index}>
      <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
        <Text style={[styles.cardTitle, { color: theme.text }]}>{title}</Text>
        {subtitle ? <Text style={[styles.cardSub, { color: theme.textMuted }]}>{subtitle}</Text> : null}
        <View style={styles.sectionBody}>{children}</View>
      </View>
    </HomeReveal>
  );
}

export function Field({ label, hint, ...input }: TextInputProps & { label: string; hint?: string }) {
  const { theme } = useListBrand();
  return (
    <View style={styles.field}>
      <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>{label}</Text>
      <TextInput
        placeholderTextColor={theme.textMuted}
        {...input}
        style={[styles.input, { color: theme.text, borderColor: theme.cardBorder }, input.multiline && styles.inputMulti, input.style]}
      />
      {hint ? <Text style={[styles.fieldHint, { color: theme.textMuted }]}>{hint}</Text> : null}
    </View>
  );
}

export function ChoicePills<T extends string>({ options, value, onChange }: { options: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const { theme, brand } = useListBrand();
  return (
    <View style={styles.choiceWrap}>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <TouchableOpacity
            key={o.id}
            onPress={() => onChange(o.id)}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={[styles.choice, on ? { backgroundColor: brand, borderColor: brand } : { backgroundColor: INNER_BLOCK, borderColor: theme.cardBorder }]}
          >
            <Text style={[styles.choiceText, { color: on ? "#FFFFFF" : theme.textSecondary }]} numberOfLines={1}>
              {o.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export function ToggleRow({ label, detail, value, onChange }: { label: string; detail?: string; value: boolean; onChange: (v: boolean) => void }) {
  const { theme, brand } = useListBrand();
  return (
    <TouchableOpacity onPress={() => onChange(!value)} activeOpacity={0.75} style={styles.toggleRow} accessibilityRole="switch" accessibilityState={{ checked: value }}>
      <View style={styles.toggleText}>
        <Text style={[styles.toggleLabel, { color: theme.text }]}>{label}</Text>
        {detail ? <Text style={[styles.fieldHint, { color: theme.textMuted }]}>{detail}</Text> : null}
      </View>
      <View style={[styles.switch, { backgroundColor: value ? brand : INNER_BLOCK, borderColor: value ? brand : theme.cardBorder }]}>
        <View style={[styles.knob, value ? styles.knobOn : null]} />
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: 22, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 18, overflow: "hidden" },
  monthRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 },
  monthBtn: { width: 34, height: 34, borderRadius: 999, backgroundColor: "rgba(0,0,0,0.22)", alignItems: "center", justifyContent: "center" },
  monthBtnOff: { opacity: 0.35 },
  monthText: { flex: 1, textAlign: "center", color: "#FFFFFF", fontSize: 15, fontWeight: "800", marginHorizontal: 8 },
  heroEyebrow: { color: "rgba(255,255,255,0.75)", fontSize: 11, fontWeight: "800", letterSpacing: 0.8 },
  heroNumber: { color: "#FFFFFF", fontSize: 38, lineHeight: 46, fontWeight: "800", letterSpacing: -1, marginTop: 4 },
  heroStats: { flexDirection: "row", gap: 8, marginTop: 14 },
  heroStat: { flex: 1, minWidth: 0, borderRadius: 14, backgroundColor: INNER_BLOCK, paddingHorizontal: 12, paddingVertical: 10 },
  heroStatValue: { color: "#FFFFFF", fontSize: 17, fontWeight: "800" },
  heroStatMuted: { color: "rgba(255,255,255,0.45)" },
  heroStatLabel: { color: "rgba(255,255,255,0.72)", fontSize: 11, fontWeight: "600", marginTop: 2 },

  card: { borderRadius: 20, borderWidth: 1, padding: 16, marginTop: 12 },
  cardTitle: { fontSize: 16, fontWeight: "800" },
  cardSub: { fontSize: 12.5, fontWeight: "500", marginTop: 2 },
  chart: { marginTop: 14, gap: 10 },
  chartRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  chartLabel: { width: 30, fontSize: 12, fontWeight: "700", textTransform: "capitalize" },
  chartTrack: { flex: 1, height: 6, borderRadius: 999, overflow: "hidden" },
  chartBar: { height: 6, borderRadius: 999 },
  chartValue: { width: 92, textAlign: "right", fontSize: 12, fontWeight: "700" },

  chargeCard: { marginTop: 10 },
  dimmed: { opacity: 0.55 },
  chargeTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  icon: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  chargeText: { flex: 1, minWidth: 0 },
  chargeName: { fontSize: 15, fontWeight: "800" },
  chargeSub: { fontSize: 12.5, fontWeight: "500", marginTop: 2 },
  chargeRight: { alignItems: "flex-end", gap: 6, maxWidth: "42%" },
  chargeValue: { fontSize: 15, fontWeight: "800" },
  strike: { textDecorationLine: "line-through" },
  statusPill: { alignSelf: "flex-start", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, marginTop: 12, maxWidth: "100%" },
  statusText: { fontSize: 12, fontWeight: "800" },
  actions: { flexDirection: "row", gap: 10, marginTop: 12 },
  action: { flex: 1, minWidth: 0, minHeight: 42, borderRadius: 999, borderWidth: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 12 },
  actionText: { fontSize: 13.5, fontWeight: "800", flexShrink: 1 },
  methodRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, marginTop: 12 },
  methodPill: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 6 },
  methodText: { fontSize: 12, fontWeight: "700" },
  undo: { flexDirection: "row", alignItems: "center", gap: 4, marginLeft: "auto", paddingVertical: 6, paddingHorizontal: 4 },
  undoText: { fontSize: 12.5, fontWeight: "700" },

  sectionBody: { marginTop: 12, gap: 12 },
  field: { gap: 6 },
  fieldLabel: { fontSize: 12.5, fontWeight: "700" },
  fieldHint: { fontSize: 12, fontWeight: "500", lineHeight: 16 },
  input: { backgroundColor: INNER_BLOCK, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, fontWeight: "600" },
  inputMulti: { minHeight: 110, textAlignVertical: "top", lineHeight: 20 },
  choiceWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  choice: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 9 },
  choiceText: { fontSize: 13, fontWeight: "700" },
  toggleRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  toggleText: { flex: 1, minWidth: 0 },
  toggleLabel: { fontSize: 14.5, fontWeight: "700" },
  switch: { width: 46, height: 28, borderRadius: 999, borderWidth: 1, padding: 3, justifyContent: "center" },
  knob: { width: 20, height: 20, borderRadius: 999, backgroundColor: "#FFFFFF" },
  knobOn: { alignSelf: "flex-end" },
});
