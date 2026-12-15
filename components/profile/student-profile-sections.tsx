import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { useAppTheme } from "@/hooks/use-app-theme";

type IconName = keyof typeof Ionicons.glyphMap;

const WHITE_SOFT = "rgba(255,255,255,0.18)";
const WHITE_TEXT = "rgba(255,255,255,0.75)";
const WARNING = "#F59E0B";
const SUCCESS = "#22C55E";

/* ---------- Hero ---------- */

export function StudentProfileHero({
  color,
  avatar,
  name,
  meta,
  goal,
  onCamera,
  onMore,
  onEditProfile,
}: {
  color: string;
  avatar?: string | null;
  name: string;
  meta: string;
  goal?: string | null;
  onCamera: () => void;
  onMore: () => void;
  onEditProfile: () => void;
}) {
  return (
    <View style={[s.hero, { backgroundColor: color }]}>
      <View style={s.heroTop}>
        <Text style={s.eyebrow}>MEU PERFIL</Text>
        <View style={s.heroActions}>
          <TouchableOpacity
            style={s.heroIconBtn}
            onPress={onCamera}
            activeOpacity={0.75}
            accessibilityLabel="Editar foto e perfil"
          >
            <Ionicons name="camera-outline" size={18} color="#fff" />
          </TouchableOpacity>
          <TouchableOpacity
            style={s.heroIconBtn}
            onPress={onMore}
            activeOpacity={0.75}
            accessibilityLabel="Mais opções"
          >
            <Ionicons name="ellipsis-horizontal" size={18} color="#fff" />
          </TouchableOpacity>
        </View>
      </View>

      <View style={s.heroIdentity}>
        <View style={s.avatarRing}>
          <View style={s.avatarInner}>
            {avatar ? (
              <Image source={{ uri: avatar }} style={s.avatarImg} />
            ) : (
              <Ionicons name="person" size={34} color={color} />
            )}
          </View>
        </View>
        <View style={s.heroNameCol}>
          <Text style={s.heroName} numberOfLines={2}>
            {name}
          </Text>
          <Text style={s.heroMeta} numberOfLines={2}>
            {meta}
          </Text>
        </View>
      </View>

      {goal ? (
        <View style={s.goalRow}>
          <Text style={s.goalLabel}>OBJETIVO</Text>
          <Text style={s.goalText} numberOfLines={3}>
            {goal}
          </Text>
        </View>
      ) : null}

      <TouchableOpacity style={s.heroEdit} onPress={onEditProfile} activeOpacity={0.75}>
        <Ionicons name="create-outline" size={16} color="#fff" />
        <Text style={s.heroEditText} numberOfLines={1}>
          Meu Perfil, Foto e Senha
        </Text>
        <Ionicons name="chevron-forward" size={16} color="#fff" />
      </TouchableOpacity>
    </View>
  );
}

/* ---------- Status (ativo / tempo / atividade) ---------- */

export function StudentStatusCard({
  color,
  items,
}: {
  color: string;
  items: { icon: IconName; label: string; value: string }[];
}) {
  const { theme } = useAppTheme();
  return (
    <View style={[s.card, s.statusCard, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
      {items.map((item, i) => (
        <View
          key={item.label}
          style={[s.statusItem, i > 0 && { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: theme.cardBorder }]}
        >
          <View style={[s.iconSquare, { backgroundColor: `${color}1F` }]}>
            <Ionicons name={item.icon} size={17} color={color} />
          </View>
          <Text style={[s.statusLabel, { color: theme.textSecondary }]} numberOfLines={1}>
            {item.label}
          </Text>
          <Text style={[s.statusValue, { color: theme.text }]} numberOfLines={1}>
            {item.value}
          </Text>
        </View>
      ))}
    </View>
  );
}

/* ---------- Faixa de números ---------- */

export type ProfileStat = {
  label: string;
  value: string;
  unit?: string;
  progress: number;
  caption: string;
};

export function StudentStatStrip({ color, stats }: { color: string; stats: ProfileStat[] }) {
  const { theme } = useAppTheme();
  return (
    <View style={[s.card, s.statStrip, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
      {stats.map((stat, i) => (
        <View
          key={stat.label}
          style={[s.statCol, i > 0 && { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: theme.cardBorder }]}
        >
          <Text style={[s.statLabel, { color: theme.textMuted }]} numberOfLines={1}>
            {stat.label}
          </Text>
          <Text style={s.statValueLine} numberOfLines={1}>
            <Text style={[s.statValue, { color: theme.text }]}>{stat.value}</Text>
            {stat.unit ? <Text style={[s.statUnit, { color: theme.textMuted }]}>{` ${stat.unit}`}</Text> : null}
          </Text>
          <View style={[s.bar, { backgroundColor: theme.cardBorder }]}>
            <View
              style={[s.barFill, { backgroundColor: color, width: `${Math.max(0, Math.min(100, stat.progress))}%` }]}
            />
          </View>
          <Text style={[s.statCaption, { color: theme.textSecondary }]} numberOfLines={1}>
            {stat.caption}
          </Text>
        </View>
      ))}
    </View>
  );
}

/* ---------- Anamnese ---------- */

export type AnamnesisTone = "pending" | "review" | "ok";

export function StudentAnamnesisCard({
  color,
  tone,
  statusLabel,
  detail,
  progress,
  actionLabel,
  onAction,
}: {
  color: string;
  tone: AnamnesisTone;
  statusLabel: string;
  detail: string;
  progress: number;
  actionLabel: string;
  onAction: () => void;
}) {
  const { theme } = useAppTheme();
  const toneColor = tone === "ok" ? SUCCESS : tone === "review" ? WARNING : color;
  const toneIcon: IconName = tone === "ok" ? "checkmark-circle" : tone === "review" ? "hourglass-outline" : "create-outline";
  const toneText = tone === "ok" ? "Concluída" : tone === "review" ? "Em revisão" : "Pendente";
  return (
    <View style={[s.card, s.anamCard, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
      <View style={s.anamTop}>
        <View style={[s.iconSquareLg, { backgroundColor: `${toneColor}1F` }]}>
          <Ionicons name="document-text-outline" size={18} color={toneColor} />
        </View>
        <View style={s.menuTextCol}>
          <Text style={[s.anamTitle, { color: theme.text }]} numberOfLines={1}>
            Anamnese
          </Text>
          <Text style={[s.menuHint, { color: theme.textSecondary }]} numberOfLines={1}>
            {statusLabel}
          </Text>
        </View>
        <View style={[s.tonePill, { backgroundColor: `${toneColor}1F` }]}>
          <Ionicons name={toneIcon} size={12} color={toneColor} />
          <Text style={[s.tonePillText, { color: toneColor }]} numberOfLines={1}>
            {toneText}
          </Text>
        </View>
      </View>
      <View style={s.anamProgressRow}>
        <View style={[s.bar, s.flex1, { backgroundColor: theme.cardBorder }]}>
          <View style={[s.barFill, { backgroundColor: toneColor, width: `${Math.max(0, Math.min(100, progress))}%` }]} />
        </View>
        <Text style={[s.anamPct, { color: theme.text }]}>{Math.round(progress)}%</Text>
      </View>
      <Text style={[s.alertDetail, { color: theme.textSecondary }]} numberOfLines={2}>
        {detail}
      </Text>
      <TouchableOpacity
        style={[s.anamBtn, tone === "ok" ? { backgroundColor: theme.cardSecondary, borderWidth: 1, borderColor: theme.cardBorder } : { backgroundColor: color }]}
        onPress={onAction}
        activeOpacity={0.75}
      >
        <Text style={[s.anamBtnText, { color: tone === "ok" ? theme.text : "#fff" }]} numberOfLines={1}>
          {actionLabel}
        </Text>
        <Ionicons name="arrow-forward" size={16} color={tone === "ok" ? theme.text : "#fff"} />
      </TouchableOpacity>
    </View>
  );
}

/* ---------- Resumo do acompanhamento ---------- */

export type SummaryMetric = { label: string; value: string; unit?: string; progress: number; tone?: "brand" | "warning" };
export type SummaryDate = { icon: IconName; label: string; value: string };

export function StudentSummaryBlocks({
  color,
  goal,
  workoutName,
  metrics,
  dates,
}: {
  color: string;
  goal?: string | null;
  workoutName?: string | null;
  metrics: SummaryMetric[];
  dates: SummaryDate[];
}) {
  const { theme } = useAppTheme();
  return (
    <View style={s.summaryWrap}>
      {goal || workoutName ? (
        <View style={[s.card, s.goalCard, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
          <View style={[s.goalAccent, { backgroundColor: color }]} />
          <View style={s.goalBody}>
            {goal ? (
              <>
                <Text style={[s.goalEyebrow, { color }]}>OBJETIVO</Text>
                <Text style={[s.goalCardText, { color: theme.text }]} numberOfLines={3}>
                  {goal}
                </Text>
              </>
            ) : null}
            {workoutName ? (
              <View style={[s.goalWorkout, goal ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.cardBorder } : null]}>
                <Ionicons name="barbell-outline" size={15} color={theme.textSecondary} />
                <Text style={[s.goalWorkoutText, { color: theme.textSecondary }]} numberOfLines={2}>
                  {workoutName}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      ) : null}

      <View style={[s.card, s.statStrip, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
        {metrics.map((m, i) => {
          const barColor = m.tone === "warning" ? WARNING : color;
          return (
            <View
              key={m.label}
              style={[s.statCol, i > 0 && { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: theme.cardBorder }]}
            >
              <Text style={[s.statLabel, { color: theme.textMuted }]} numberOfLines={1}>
                {m.label}
              </Text>
              <Text style={s.statValueLine} numberOfLines={1}>
                <Text style={[s.statValue, { color: theme.text }]}>{m.value}</Text>
                {m.unit ? <Text style={[s.statUnit, { color: theme.textMuted }]}>{` ${m.unit}`}</Text> : null}
              </Text>
              <View style={[s.bar, { backgroundColor: theme.cardBorder }]}>
                <View style={[s.barFill, { backgroundColor: barColor, width: `${Math.max(0, Math.min(100, m.progress))}%` }]} />
              </View>
            </View>
          );
        })}
      </View>

      <View style={[s.card, s.summaryCard, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
        {dates.map((d, i) => (
          <View
            key={d.label}
            style={[s.dateRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.cardBorder }]}
          >
            <Ionicons name={d.icon} size={17} color={theme.textSecondary} />
            <Text style={[s.dateLabel, { color: theme.textSecondary }]} numberOfLines={1}>
              {d.label}
            </Text>
            <Text style={[s.dateValue, { color: theme.text }]} numberOfLines={1}>
              {d.value}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/* ---------- Próxima sessão / avaliação ---------- */

export function StudentScheduleCards({
  color,
  items,
}: {
  color: string;
  items: { icon: IconName; label: string; value: string }[];
}) {
  const { theme } = useAppTheme();
  return (
    <View style={s.grid}>
      {items.map((item) => (
        <View
          key={item.label}
          style={[s.card, s.scheduleCard, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
        >
          <View style={[s.iconSquare, { backgroundColor: `${color}1F` }]}>
            <Ionicons name={item.icon} size={17} color={color} />
          </View>
          <View>
            <Text style={[s.scheduleLabel, { color: theme.textSecondary }]} numberOfLines={1}>
              {item.label}
            </Text>
            <Text style={[s.scheduleValue, { color: theme.text }]} numberOfLines={2}>
              {item.value}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

/* ---------- Cabeçalho de seção ---------- */

export function ProfileSectionHeader({ title, badge }: { title: string; badge?: string }) {
  const { theme } = useAppTheme();
  return (
    <View style={s.sectionHeader}>
      <Text style={[s.sectionTitle, { color: theme.text }]} numberOfLines={1}>
        {title}
      </Text>
      {badge ? (
        <View style={[s.countPill, { backgroundColor: theme.cardSecondary, borderColor: theme.cardBorder }]}>
          <Text style={[s.countPillText, { color: theme.textSecondary }]} numberOfLines={1}>
            {badge}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/* ---------- Alertas ---------- */

export type ProfileAlertItem = { id: string; title: string; detail: string; tone?: string };

export function StudentAlertList<T extends ProfileAlertItem>({
  color,
  alerts,
  onSelect,
  footer,
}: {
  color: string;
  alerts: T[];
  onSelect: (alert: T) => void;
  footer?: React.ReactNode;
}) {
  const { theme } = useAppTheme();
  return (
    <View style={[s.card, s.listCard, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
      {alerts.map((alert, i) => {
        const tone = alert.tone === "danger" ? color : WARNING;
        return (
          <TouchableOpacity
            key={alert.id}
            style={[s.alertRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.cardBorder }]}
            onPress={() => onSelect(alert)}
            activeOpacity={0.75}
          >
            <View style={[s.alertBar, { backgroundColor: tone }]} />
            <View style={s.alertText}>
              <Text style={[s.alertTitle, { color: theme.text }]} numberOfLines={2}>
                {alert.title}
              </Text>
              <Text style={[s.alertDetail, { color: theme.textSecondary }]} numberOfLines={2}>
                {alert.detail}
              </Text>
            </View>
            <View style={[s.actionPill, { backgroundColor: `${color}1F` }]}>
              <Text style={[s.actionPillText, { color }]}>Ação</Text>
              <Ionicons name="chevron-forward" size={12} color={color} />
            </View>
          </TouchableOpacity>
        );
      })}
      {footer}
    </View>
  );
}

/* ---------- Lista agrupada (estilo iOS) ---------- */

export type ProfileMenuItem = { key: string; icon: IconName; label: string; hint?: string; badge?: number; onPress: () => void };

export function StudentMenuGroup({ color, items }: { color: string; items: ProfileMenuItem[] }) {
  const { theme } = useAppTheme();
  return (
    <View style={[s.card, s.listCard, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
      {items.map((item, i) => (
        <TouchableOpacity
          key={item.key}
          style={s.menuRow}
          onPress={item.onPress}
          activeOpacity={0.75}
          accessibilityRole="button"
        >
          <View style={[s.iconSquare, { backgroundColor: `${color}1F` }]}>
            <Ionicons name={item.icon} size={17} color={color} />
          </View>
          <View
            style={[
              s.menuBody,
              i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.cardBorder },
            ]}
          >
            <View style={s.menuTextCol}>
              <Text style={[s.menuLabel, { color: theme.text }]} numberOfLines={1}>
                {item.label}
              </Text>
              {item.hint ? (
                <Text style={[s.menuHint, { color: theme.textSecondary }]} numberOfLines={1}>
                  {item.hint}
                </Text>
              ) : null}
            </View>
            {item.badge ? (
              <View style={[s.menuBadge, { backgroundColor: color }]}>
                <Text style={s.menuBadgeText}>{item.badge > 99 ? "99+" : item.badge}</Text>
              </View>
            ) : null}
            <Ionicons name="chevron-forward" size={16} color={theme.textMuted} />
          </View>
        </TouchableOpacity>
      ))}
    </View>
  );
}

/* ---------- Destaque vermelho (Evolução de cargas) ---------- */

export function StudentFeatureRow({
  color,
  icon,
  title,
  subtitle,
  onPress,
}: {
  color: string;
  icon: IconName;
  title: string;
  subtitle: string;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity style={[s.feature, { backgroundColor: color }]} onPress={onPress} activeOpacity={0.75}>
      <View style={[s.iconSquare, { backgroundColor: WHITE_SOFT }]}>
        <Ionicons name={icon} size={18} color="#fff" />
      </View>
      <View style={s.menuTextCol}>
        <Text style={s.featureTitle} numberOfLines={1}>
          {title}
        </Text>
        <Text style={s.featureSub} numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color="#fff" />
    </TouchableOpacity>
  );
}

/* ---------- Resumo (linhas rótulo/valor) ---------- */

export function StudentSummaryCard({ rows }: { rows: { label: string; value: string }[] }) {
  const { theme } = useAppTheme();
  return (
    <View style={[s.card, s.summaryCard, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
      {rows.map((row, i) => (
        <View
          key={row.label}
          style={[s.summaryRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.cardBorder }]}
        >
          <Text style={[s.summaryLabel, { color: theme.textSecondary }]} numberOfLines={2}>
            {row.label}
          </Text>
          <Text style={[s.summaryValue, { color: theme.text }]} numberOfLines={2}>
            {row.value}
          </Text>
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  hero: { borderRadius: 22, padding: 20, gap: 16 },
  heroTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  eyebrow: { color: WHITE_TEXT, fontSize: 11, fontWeight: "700", letterSpacing: 0.8 },
  heroActions: { flexDirection: "row", gap: 8 },
  heroIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: WHITE_SOFT,
    alignItems: "center",
    justifyContent: "center",
  },
  heroIdentity: { flexDirection: "row", alignItems: "center", gap: 14 },
  avatarRing: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 3,
    borderColor: "#fff",
    padding: 3,
  },
  avatarInner: {
    flex: 1,
    borderRadius: 40,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  avatarImg: { width: "100%", height: "100%" },
  heroNameCol: { flex: 1, minWidth: 0 },
  heroName: { color: "#fff", fontSize: 24, fontWeight: "800", lineHeight: 28 },
  heroMeta: { color: WHITE_TEXT, fontSize: 13, fontWeight: "600", marginTop: 4 },
  goalRow: { borderLeftWidth: 2, borderLeftColor: "rgba(255,255,255,0.5)", paddingLeft: 12, gap: 3 },
  goalLabel: { color: WHITE_TEXT, fontSize: 10, fontWeight: "700", letterSpacing: 0.8 },
  goalText: { color: "#fff", fontSize: 16, fontWeight: "700", lineHeight: 21 },
  heroEdit: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: WHITE_SOFT,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  heroEditText: { flex: 1, color: "#fff", fontSize: 14, fontWeight: "700" },

  card: { borderWidth: 1, borderRadius: 20 },
  flex1: { flex: 1 },
  statusCard: { flexDirection: "row", paddingVertical: 14, borderRadius: 18 },
  statusItem: { flex: 1, minWidth: 0, alignItems: "center", paddingHorizontal: 8, gap: 6 },
  statusLabel: { fontSize: 11, fontWeight: "600" },
  statusValue: { fontSize: 14, fontWeight: "800", marginTop: -2 },
  statStrip: { flexDirection: "row", paddingVertical: 16 },
  statCol: { flex: 1, paddingHorizontal: 14, gap: 8, minWidth: 0 },
  statLabel: { fontSize: 12, fontWeight: "600" },
  statValueLine: { height: 30, lineHeight: 30 },
  statValue: { fontSize: 26, fontWeight: "800" },
  statUnit: { fontSize: 13, fontWeight: "600" },
  statCaption: { fontSize: 11, fontWeight: "600" },
  anamCard: { padding: 16, gap: 12 },
  anamTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  iconSquareLg: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  anamTitle: { fontSize: 16, fontWeight: "800" },
  tonePill: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  tonePillText: { fontSize: 12, fontWeight: "800" },
  anamProgressRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  anamPct: { fontSize: 13, fontWeight: "800", width: 40, textAlign: "right" },
  anamBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 14, paddingVertical: 13 },
  anamBtnText: { fontSize: 15, fontWeight: "800" },
  summaryWrap: { gap: 10 },
  goalCard: { flexDirection: "row", borderRadius: 20, overflow: "hidden" },
  goalAccent: { width: 4 },
  goalBody: { flex: 1, padding: 16, gap: 4 },
  goalEyebrow: { fontSize: 11, fontWeight: "800", letterSpacing: 0.8 },
  goalCardText: { fontSize: 18, fontWeight: "800", lineHeight: 23 },
  goalWorkout: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10, paddingTop: 10 },
  goalWorkoutText: { flex: 1, fontSize: 13, fontWeight: "600" },
  dateRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 13 },
  dateLabel: { fontSize: 14, fontWeight: "600", flexShrink: 1 },
  dateValue: { flex: 1, textAlign: "right", fontSize: 14, fontWeight: "800" },
  bar: { height: 6, borderRadius: 999, overflow: "hidden" },
  barFill: { height: 6, borderRadius: 999 },

  grid: { flexDirection: "row", justifyContent: "space-between" },
  scheduleCard: { width: "48.5%", height: 124, padding: 14, justifyContent: "space-between" },
  iconSquare: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  scheduleLabel: { fontSize: 12, fontWeight: "600" },
  scheduleValue: { fontSize: 15, fontWeight: "800", marginTop: 2, lineHeight: 19 },

  sectionHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10, gap: 8 },
  sectionTitle: { fontSize: 18, fontWeight: "700", flexShrink: 1 },
  countPill: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 4 },
  countPillText: { fontSize: 12, fontWeight: "700" },

  listCard: { overflow: "hidden" },
  alertRow: { flexDirection: "row", alignItems: "center", paddingVertical: 14, paddingRight: 14, gap: 12 },
  alertBar: { width: 4, alignSelf: "stretch", borderTopRightRadius: 4, borderBottomRightRadius: 4 },
  alertText: { flex: 1, minWidth: 0, gap: 2 },
  alertTitle: { fontSize: 14, fontWeight: "700" },
  alertDetail: { fontSize: 13, lineHeight: 17 },
  actionPill: { flexDirection: "row", alignItems: "center", gap: 2, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  actionPillText: { fontSize: 12, fontWeight: "800" },

  menuRow: { flexDirection: "row", alignItems: "center", paddingLeft: 14, gap: 12 },
  menuBody: { flex: 1, flexDirection: "row", alignItems: "center", paddingVertical: 14, paddingRight: 14, gap: 8, minHeight: 56 },
  menuTextCol: { flex: 1, minWidth: 0 },
  menuBadge: { minWidth: 22, height: 22, borderRadius: 999, paddingHorizontal: 7, alignItems: "center", justifyContent: "center" },
  menuBadgeText: { color: "#fff", fontSize: 12, fontWeight: "800" },
  menuLabel: { fontSize: 15, fontWeight: "700" },
  menuHint: { fontSize: 12, marginTop: 1 },

  feature: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 20, padding: 16 },
  featureTitle: { color: "#fff", fontSize: 16, fontWeight: "800" },
  featureSub: { color: WHITE_TEXT, fontSize: 12, fontWeight: "600", marginTop: 2 },

  summaryCard: { paddingHorizontal: 16 },
  summaryRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 12, gap: 12 },
  summaryLabel: { fontSize: 13, fontWeight: "600", flexShrink: 1, maxWidth: "48%" },
  summaryValue: { fontSize: 14, fontWeight: "700", textAlign: "right", flex: 1 },
});
