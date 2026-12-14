import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { UserAvatar } from "@/components/user-avatar";
import { useAppTheme } from "@/hooks/use-app-theme";
import type {
  TrainerHomeShortcut,
  TrainerHomeStudentSummary,
  TrainerHomeTodayIndicator,
} from "@/services/trainer-home-store";

type IconName = keyof typeof Ionicons.glyphMap;

/* ---------- Cabeçalho de seção ---------- */

function SectionTitle({
  title,
  detail,
  actionLabel,
  actionIcon,
  onAction,
  brandColor,
}: {
  title: string;
  detail?: string;
  actionLabel?: string;
  actionIcon?: IconName;
  onAction?: () => void;
  brandColor: string;
}) {
  const { theme } = useAppTheme();
  return (
    <View style={styles.sectionHeader}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.sectionTitle, { color: theme.text }]}>{title}</Text>
        {detail ? <Text style={[styles.sectionDetail, { color: theme.textSecondary }]}>{detail}</Text> : null}
      </View>
      {actionLabel && onAction ? (
        <TouchableOpacity
          style={[styles.sectionAction, { backgroundColor: theme.cardSecondary, borderColor: theme.cardBorder }]}
          onPress={onAction}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
        >
          {actionIcon ? <Ionicons name={actionIcon} size={14} color={brandColor} /> : null}
          <Text style={[styles.sectionActionText, { color: theme.text }]}>{actionLabel}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

/* ---------- Resumo do dia (indicadores personalizáveis) ---------- */

export function TrainerSummaryGrid({
  indicators,
  brandColor,
  onPressIndicator,
  onCustomize,
}: {
  indicators: TrainerHomeTodayIndicator[];
  brandColor: string;
  onPressIndicator: (indicator: TrainerHomeTodayIndicator) => void;
  onCustomize: () => void;
}) {
  const { theme } = useAppTheme();
  return (
    <View style={[styles.panel, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
      <SectionTitle
        title="Resumo do dia"
        detail="Toque para abrir cada lista"
        actionLabel="Personalizar"
        actionIcon="options-outline"
        onAction={onCustomize}
        brandColor={brandColor}
      />
      {indicators.length ? (
        <View style={styles.grid}>
          {indicators.map((indicator) => (
            <TouchableOpacity
              key={indicator.id}
              style={[styles.statCard, { backgroundColor: theme.cardSecondary, borderColor: theme.cardBorder }]}
              onPress={() => onPressIndicator(indicator)}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel={`${indicator.label}: ${indicator.value}`}
            >
              <View style={styles.statTop}>
                <View style={[styles.iconSquare, { backgroundColor: `${brandColor}1F` }]}>
                  <Ionicons name={indicator.icon as IconName} size={18} color={brandColor} />
                </View>
                <Ionicons name="chevron-forward" size={14} color={theme.textMuted} />
              </View>
              <View>
                <Text style={[styles.statValue, { color: indicator.value ? theme.text : theme.textMuted }]}>
                  {indicator.value}
                </Text>
                <Text style={[styles.statLabel, { color: theme.textSecondary }]} numberOfLines={2}>
                  {indicator.label}
                </Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      ) : (
        <TouchableOpacity style={styles.emptyBox} onPress={onCustomize} activeOpacity={0.75}>
          <Ionicons name="grid-outline" size={24} color={brandColor} />
          <Text style={[styles.emptyTitle, { color: theme.text }]}>Nenhum indicador ativo</Text>
          <Text style={[styles.emptyText, { color: theme.textSecondary }]}>Escolha quais cards devem aparecer nesta área.</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

/* ---------- Precisa de atenção ---------- */

type AttentionSeverity = "danger" | "warning" | "neutral" | "info";
type AttentionAction = { label: string; icon: IconName; route: string; withStudent: boolean };
export type AttentionReason = { key: string; label: string; severity: AttentionSeverity; action: AttentionAction };

// Cores semânticas de gravidade (não são cor de marca).
const SEVERITY_COLORS: Record<Exclude<AttentionSeverity, "info">, string> = {
  danger: "#EF4444",
  warning: "#F59E0B",
  neutral: "#8E8E93",
};

const ACTION_FEEDBACK: AttentionAction = { label: "Ver feedback", icon: "chatbox-ellipses-outline", route: "/trainer-feedback-hub", withStudent: false };
const ACTION_RENEW: AttentionAction = { label: "Renovar treino", icon: "barbell-outline", route: "/training", withStudent: true };
const ACTION_MESSAGE: AttentionAction = { label: "Mensagem", icon: "chatbubble-outline", route: "/messages", withStudent: true };
const ACTION_REASSESS: AttentionAction = { label: "Reavaliar", icon: "repeat-outline", route: "/trainer-reassessments", withStudent: false };

/** Todos os motivos do aluno, do mais grave ao mais leve. */
export function getAttentionReasons(student: TrainerHomeStudentSummary): AttentionReason[] {
  const reasons: AttentionReason[] = [];
  if (student.hasPain) reasons.push({ key: "pain", label: "Relato de dor", severity: "danger", action: ACTION_FEEDBACK });
  if (student.hasNoWorkout) reasons.push({ key: "no-workout", label: "Sem treino ativo", severity: "warning", action: ACTION_RENEW });
  if (student.hasWorkoutExpiring) reasons.push({ key: "expiring", label: "Treino vencendo", severity: "warning", action: ACTION_RENEW });
  if (student.hasFeedbackPending) reasons.push({ key: "feedback", label: "Feedback pendente", severity: "info", action: ACTION_FEEDBACK });
  if (student.hasAbsentRecently) reasons.push({ key: "absent", label: "Parado", severity: "neutral", action: ACTION_MESSAGE });
  if (student.hasReassessmentPending) reasons.push({ key: "reassess", label: "Reavaliação", severity: "neutral", action: ACTION_REASSESS });
  if (!reasons.length) reasons.push({ key: "follow", label: student.nextAction || "Acompanhar", severity: "info", action: ACTION_MESSAGE });
  return reasons;
}

export function TrainerAttentionList({
  students,
  total,
  queueCount,
  brandColor,
  onOpenStudent,
  onOpenQueue,
}: {
  students: TrainerHomeStudentSummary[];
  total: number;
  queueCount: number;
  brandColor: string;
  onOpenStudent: (student: TrainerHomeStudentSummary) => void;
  onOpenQueue: () => void;
}) {
  const { theme } = useAppTheme();

  const runAction = (action: AttentionAction, student: TrainerHomeStudentSummary) => {
    router.push((action.withStudent ? { pathname: action.route, params: { studentId: student.id } } : action.route) as never);
  };

  return (
    <View style={[styles.panel, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
      <SectionTitle
        title="Precisa de atenção"
        detail={total ? `${total} ${total === 1 ? "aluno precisa" : "alunos precisam"} de você` : "Nenhuma pendência agora"}
        brandColor={brandColor}
      />
      {students.length ? (
        <View style={{ gap: 10 }}>
          {students.map((student) => {
            const reasons = getAttentionReasons(student);
            const main = reasons[0];
            const color = main.severity === "info" ? brandColor : SEVERITY_COLORS[main.severity];
            const extra = reasons.length - 1;
            return (
              <View
                key={student.id}
                style={[styles.attentionCard, { backgroundColor: theme.cardSecondary, borderColor: theme.cardBorder }]}
              >
                <TouchableOpacity
                  style={styles.attentionRow}
                  onPress={() => onOpenStudent(student)}
                  activeOpacity={0.75}
                  accessibilityRole="button"
                  accessibilityLabel={`Abrir ${student.name}: ${reasons.map((r) => r.label).join(", ")}`}
                >
                  <UserAvatar uri={student.avatar} size={40} />
                  <View style={styles.attentionText}>
                    <Text style={[styles.attentionName, { color: theme.text }]} numberOfLines={1}>
                      {student.name}
                    </Text>
                    <Text style={[styles.attentionMeta, { color: theme.textSecondary }]} numberOfLines={1}>
                      {student.lastActivityLabel || "Sem atividade registrada"}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={15} color={theme.textMuted} />
                </TouchableOpacity>

                <View style={styles.attentionFooter}>
                  <View style={styles.reasonGroup}>
                    <View style={[styles.reasonPill, { backgroundColor: `${color}1F` }]}>
                      <View style={[styles.reasonDot, { backgroundColor: color }]} />
                      <Text style={[styles.reasonText, { color }]} numberOfLines={1}>
                        {main.label}
                      </Text>
                    </View>
                    {extra > 0 ? (
                      <View
                        style={[styles.morePill, { borderColor: theme.cardBorder }]}
                        accessibilityLabel={`Mais ${extra}: ${reasons.slice(1).map((r) => r.label).join(", ")}`}
                      >
                        <Text style={[styles.moreText, { color: theme.textSecondary }]}>+{extra}</Text>
                      </View>
                    ) : null}
                  </View>
                  <TouchableOpacity
                    style={[styles.actionPill, { borderColor: `${brandColor}66`, backgroundColor: `${brandColor}14` }]}
                    onPress={() => runAction(main.action, student)}
                    activeOpacity={0.75}
                    accessibilityRole="button"
                    accessibilityLabel={`${main.action.label} para ${student.name}`}
                    hitSlop={{ top: 6, bottom: 6 }}
                  >
                    <Ionicons name={main.action.icon} size={14} color={brandColor} />
                    <Text style={[styles.actionText, { color: theme.text }]} numberOfLines={1}>
                      {main.action.label}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}
        </View>
      ) : (
        <View style={styles.emptyBox}>
          <View style={[styles.iconSquare, { backgroundColor: `${brandColor}1F` }]}>
            <Ionicons name="checkmark-done" size={18} color={brandColor} />
          </View>
          <Text style={[styles.emptyTitle, { color: theme.text }]}>Tudo em dia</Text>
          <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
            Nenhum aluno com dor, treino vencido ou parado. Bom trabalho.
          </Text>
        </View>
      )}
      <TouchableOpacity
        style={[styles.footerButton, { backgroundColor: theme.cardSecondary, borderColor: theme.cardBorder }]}
        onPress={onOpenQueue}
        activeOpacity={0.75}
        accessibilityRole="button"
        accessibilityLabel="Abrir fila de atenção"
      >
        <Text style={[styles.footerButtonText, { color: theme.text }]} numberOfLines={1}>
          {queueCount ? `Fila de atenção · ${queueCount} ${queueCount === 1 ? "item" : "itens"}` : "Abrir fila de atenção"}
        </Text>
        <Ionicons name="arrow-forward" size={14} color={brandColor} />
      </TouchableOpacity>
    </View>
  );
}

/* ---------- Atalhos rápidos ---------- */

export type TrainerQuickAction = { id: string; icon: IconName; title: string; detail: string; onPress: () => void };

export function TrainerQuickActions({ actions, brandColor }: { actions: TrainerQuickAction[]; brandColor: string }) {
  const { theme } = useAppTheme();
  return (
    <View style={styles.block}>
      <SectionTitle title="Atalhos rápidos" brandColor={brandColor} />
      <View style={styles.grid}>
        {actions.map((action) => (
          <TouchableOpacity
            key={action.id}
            style={[styles.quickCard, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
            onPress={action.onPress}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel={`${action.title}: ${action.detail}`}
          >
            <View style={[styles.iconSquare, { backgroundColor: `${brandColor}1F` }]}>
              <Ionicons name={action.icon} size={18} color={brandColor} />
            </View>
            <View style={styles.quickText}>
              <Text style={[styles.quickTitle, { color: theme.text }]} numberOfLines={1}>
                {action.title}
              </Text>
              <Text style={[styles.quickDetail, { color: theme.textSecondary }]} numberOfLines={1}>
                {action.detail}
              </Text>
            </View>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

/* ---------- Mais ferramentas (atalhos personalizáveis + protocolos) ---------- */

export function TrainerToolsSection({
  shortcuts,
  totalShortcuts,
  showAll,
  brandColor,
  onPressShortcut,
  onToggleAll,
  onCustomize,
  onAerobic,
}: {
  shortcuts: TrainerHomeShortcut[];
  totalShortcuts: number;
  showAll: boolean;
  brandColor: string;
  onPressShortcut: (shortcut: TrainerHomeShortcut) => void;
  onToggleAll: () => void;
  onCustomize: () => void;
  onAerobic: () => void;
}) {
  const { theme } = useAppTheme();
  return (
    <View style={styles.block}>
      <SectionTitle
        title="Mais ferramentas"
        actionLabel="Personalizar"
        actionIcon="settings-outline"
        onAction={onCustomize}
        brandColor={brandColor}
      />

      <TouchableOpacity
        style={[styles.rowCard, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
        onPress={onAerobic}
        activeOpacity={0.75}
        accessibilityRole="button"
        accessibilityLabel="Protocolos Aeróbicos e IA"
      >
        <View style={[styles.iconSquare, { backgroundColor: `${brandColor}1F`, marginBottom: 0 }]}>
          <Ionicons name="pulse" size={18} color={brandColor} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.quickTitle, { color: theme.text }]}>Protocolos Aeróbicos & IA</Text>
          <Text style={[styles.quickDetail, { color: theme.textSecondary }]} numberOfLines={2}>
            Testes de Conconi, gerador com IA e editor de blocos
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={16} color={theme.textMuted} />
      </TouchableOpacity>

      <View style={styles.grid}>
        {shortcuts.map((shortcut) => (
          <TouchableOpacity
            key={shortcut.id}
            style={[styles.toolCard, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
            onPress={() => onPressShortcut(shortcut)}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel={`${shortcut.label}: ${shortcut.detail}`}
          >
            <View style={styles.statTop}>
              <View style={[styles.iconSquare, { backgroundColor: `${brandColor}1F` }]}>
                <Ionicons name={shortcut.icon as IconName} size={18} color={brandColor} />
              </View>
              {shortcut.badge ? (
                <View style={[styles.countPill, { backgroundColor: brandColor }]}>
                  <Text style={styles.countPillText}>{shortcut.badge}</Text>
                </View>
              ) : null}
            </View>
            <View>
              <Text style={[styles.quickTitle, { color: theme.text }]} numberOfLines={1}>
                {shortcut.label}
              </Text>
              <Text style={[styles.quickDetail, { color: theme.textSecondary }]} numberOfLines={2}>
                {shortcut.detail}
              </Text>
            </View>
          </TouchableOpacity>
        ))}
      </View>

      {totalShortcuts > 8 ? (
        <TouchableOpacity
          style={[styles.footerButton, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
          onPress={onToggleAll}
          activeOpacity={0.75}
          accessibilityRole="button"
        >
          <Text style={[styles.footerButtonText, { color: theme.text }]}>
            {showAll ? "Ver menos" : `Ver todos os ${totalShortcuts} atalhos`}
          </Text>
          <Ionicons name={showAll ? "chevron-up" : "chevron-down"} size={14} color={brandColor} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { marginTop: 16, borderRadius: 22, borderWidth: 1, padding: 18 },
  block: { marginTop: 22 },
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 14 },
  sectionTitle: { fontSize: 19, fontWeight: "800", letterSpacing: -0.3 },
  sectionDetail: { fontSize: 13, fontWeight: "500", marginTop: 3 },
  sectionAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
  },
  sectionActionText: { fontSize: 12.5, fontWeight: "700" },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 10 },
  iconSquare: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  statCard: { width: "48.5%", height: 124, borderRadius: 18, borderWidth: 1, padding: 14, justifyContent: "space-between" },
  statTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  statValue: { fontSize: 28, fontWeight: "800", letterSpacing: -0.8 },
  statLabel: { fontSize: 12.5, lineHeight: 16, fontWeight: "600" },
  emptyBox: { alignItems: "center", paddingVertical: 14, gap: 6 },
  emptyTitle: { fontSize: 15, fontWeight: "800" },
  emptyText: { fontSize: 13, textAlign: "center", lineHeight: 18 },
  attentionCard: { borderRadius: 18, borderWidth: 1, paddingHorizontal: 12, paddingTop: 4, paddingBottom: 12 },
  attentionRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8 },
  attentionText: { flex: 1, minWidth: 0 },
  attentionName: { fontSize: 15, fontWeight: "700" },
  attentionMeta: { fontSize: 12, fontWeight: "500", marginTop: 2 },
  attentionFooter: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 2 },
  reasonGroup: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 6 },
  reasonPill: { flexShrink: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, paddingHorizontal: 10, height: 28 },
  reasonDot: { width: 6, height: 6, borderRadius: 3 },
  reasonText: { flexShrink: 1, fontSize: 12, fontWeight: "800" },
  morePill: { height: 28, minWidth: 32, paddingHorizontal: 8, borderRadius: 999, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  moreText: { fontSize: 12, fontWeight: "800" },
  actionPill: { flexShrink: 0, flexDirection: "row", alignItems: "center", gap: 6, height: 32, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1 },
  actionText: { fontSize: 12.5, fontWeight: "700" },
  footerButton: {
    marginTop: 12,
    height: 44,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  footerButtonText: { fontSize: 13.5, fontWeight: "700" },
  quickCard: { width: "48.5%", height: 112, borderRadius: 18, borderWidth: 1, padding: 14, justifyContent: "space-between" },
  quickText: { minWidth: 0 },
  quickTitle: { fontSize: 15, fontWeight: "800" },
  quickDetail: { fontSize: 12.5, lineHeight: 17, fontWeight: "500", marginTop: 2 },
  rowCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    marginBottom: 10,
  },
  toolCard: { width: "48.5%", height: 128, borderRadius: 18, borderWidth: 1, padding: 14, justifyContent: "space-between" },
  countPill: { minWidth: 22, height: 22, borderRadius: 999, paddingHorizontal: 6, alignItems: "center", justifyContent: "center" },
  countPillText: { color: "#FFFFFF", fontSize: 11, fontWeight: "800" },
});

/* ---------- Seção de links em linhas (Rotina, Desempenho, Agenda do dia) ---------- */

export type TrainerLinkRow = { id: string; icon: IconName; title: string; detail: string; badge?: number; onPress: () => void };

export function TrainerLinkSection({ title, rows, brandColor }: { title: string; rows: TrainerLinkRow[]; brandColor: string }) {
  const { theme } = useAppTheme();
  return (
    <View style={styles.block}>
      <SectionTitle title={title} brandColor={brandColor} />
      <View style={[linkStyles.box, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
        {rows.map((row, index) => (
          <TouchableOpacity
            key={row.id}
            style={[linkStyles.row, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.cardBorder }]}
            onPress={row.onPress}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel={`${row.title}: ${row.detail}`}
          >
            <View style={[styles.iconSquare, { backgroundColor: `${brandColor}1F` }]}>
              <Ionicons name={row.icon} size={18} color={brandColor} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.quickTitle, { color: theme.text }]} numberOfLines={1}>{row.title}</Text>
              <Text style={[styles.quickDetail, { color: theme.textSecondary }]} numberOfLines={1}>{row.detail}</Text>
            </View>
            {row.badge ? (
              <View style={[styles.countPill, { backgroundColor: brandColor }]}>
                <Text style={styles.countPillText}>{row.badge}</Text>
              </View>
            ) : null}
            <Ionicons name="chevron-forward" size={15} color={theme.textMuted} />
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const linkStyles = StyleSheet.create({
  box: { borderRadius: 22, borderWidth: 1, paddingHorizontal: 14 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 13 },
});
