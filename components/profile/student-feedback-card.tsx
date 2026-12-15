import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { useAppTheme } from "@/hooks/use-app-theme";
import {
  TrainingFeedback,
  formatFeedbackDate,
  getFeedbackStatusLabel,
} from "@/services/feedback-store";

const WHITE_SOFT = "rgba(255,255,255,0.18)";
const WHITE_TEXT = "rgba(255,255,255,0.75)";
const WARNING = "#F59E0B";
const SUCCESS = "#22C55E";

/** Resumo vermelho no topo da lista de feedbacks do aluno. */
export function StudentFeedbackSummary({ color, feedbacks }: { color: string; feedbacks: TrainingFeedback[] }) {
  const total = feedbacks.length;
  const answered = feedbacks.filter((f) => f.responses.length > 0).length;
  const avg = total ? feedbacks.reduce((sum, f) => sum + (f.rating || 0), 0) / total : 0;
  const items = [
    { label: "Enviados", value: String(total) },
    { label: "Respondidos", value: String(answered) },
    { label: "Nota média", value: total ? avg.toFixed(1).replace(".", ",") : "--" },
  ];
  return (
    <View style={[s.hero, { backgroundColor: color }]}>
      <Text style={s.eyebrow}>SEUS FEEDBACKS</Text>
      <Text style={s.heroTitle} numberOfLines={2}>
        {total === 0
          ? "Conte como foi seu treino"
          : answered === total
            ? "Tudo respondido pelo seu personal"
            : `${total - answered} aguardando resposta`}
      </Text>
      <View style={s.heroStats}>
        {items.map((item) => (
          <View key={item.label} style={s.heroStat}>
            <Text style={s.heroStatValue} numberOfLines={1}>
              {item.value}
            </Text>
            <Text style={s.heroStatLabel} numberOfLines={1}>
              {item.label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

export function StudentFeedbackCard({
  color,
  item,
  onPress,
}: {
  color: string;
  item: TrainingFeedback;
  onPress: () => void;
}) {
  const { theme } = useAppTheme();
  const answered = item.responses.length > 0;
  const stateColor = answered ? SUCCESS : WARNING;
  return (
    <TouchableOpacity
      style={[s.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
      onPress={onPress}
      activeOpacity={0.75}
    >
      <View style={s.head}>
        <View style={[s.iconSquare, { backgroundColor: `${color}1F` }]}>
          <Ionicons name="fitness-outline" size={17} color={color} />
        </View>
        <View style={s.headText}>
          <Text style={[s.title, { color: theme.text }]} numberOfLines={1}>
            {item.workoutName}
          </Text>
          <Text style={[s.date, { color: theme.textSecondary }]} numberOfLines={1}>
            {formatFeedbackDate(item.finishedAt)}
            {item.durationMinutes ? ` · ${item.durationMinutes} min` : ""}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={16} color={theme.textMuted} />
      </View>

      <View style={[s.metrics, { borderColor: theme.cardBorder }]}>
        <View style={s.metric}>
          <Text style={[s.metricLabel, { color: theme.textMuted }]}>Nota</Text>
          <View style={s.stars}>
            {[1, 2, 3, 4, 5].map((star) => (
              <Ionicons key={star} name={item.rating >= star ? "star" : "star-outline"} size={13} color={color} />
            ))}
          </View>
        </View>
        <View style={[s.metric, s.metricDivider, { borderLeftColor: theme.cardBorder }]}>
          <Text style={[s.metricLabel, { color: theme.textMuted }]}>Intensidade</Text>
          <Text style={[s.metricValue, { color: theme.text }]} numberOfLines={1}>
            {item.intensity}
          </Text>
        </View>
        <View style={[s.metric, s.metricDivider, { borderLeftColor: theme.cardBorder }]}>
          <Text style={[s.metricLabel, { color: theme.textMuted }]}>Situação</Text>
          <Text style={[s.metricValue, { color: theme.text }]} numberOfLines={1}>
            {getFeedbackStatusLabel(item.status)}
          </Text>
        </View>
      </View>

      <Text style={[s.comment, { color: item.comment ? theme.text : theme.textSecondary }]} numberOfLines={3}>
        {item.comment || "Você não adicionou comentário."}
      </Text>

      <View style={s.pills}>
        <View style={[s.pill, { backgroundColor: `${stateColor}1F` }]}>
          <Ionicons name={answered ? "chatbubble" : "time-outline"} size={12} color={stateColor} />
          <Text style={[s.pillText, { color: stateColor }]} numberOfLines={1}>
            {answered ? `${item.responses.length} resposta(s)` : "Aguardando resposta"}
          </Text>
        </View>
        {item.hasPain ? (
          <View style={[s.pill, { backgroundColor: `${color}1F` }]}>
            <Ionicons name="alert-circle-outline" size={12} color={color} />
            <Text style={[s.pillText, { color }]} numberOfLines={1}>
              Dor informada
            </Text>
          </View>
        ) : null}
      </View>
    </TouchableOpacity>
  );
}

export function StudentFeedbackEmpty({ color, onOpenTraining }: { color: string; onOpenTraining: () => void }) {
  const { theme } = useAppTheme();
  return (
    <View style={[s.card, s.empty, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
      <View style={[s.iconSquare, { backgroundColor: `${color}1F` }]}>
        <Ionicons name="chatbubble-ellipses-outline" size={17} color={color} />
      </View>
      <Text style={[s.emptyTitle, { color: theme.text }]}>Nenhum feedback enviado</Text>
      <Text style={[s.comment, { color: theme.textSecondary }]}>
        Ao finalizar um treino, conte como foi. Seu personal responde por aqui.
      </Text>
      <TouchableOpacity style={[s.emptyBtn, { backgroundColor: color }]} onPress={onOpenTraining} activeOpacity={0.75}>
        <Text style={s.emptyBtnText}>Ver meus treinos</Text>
        <Ionicons name="arrow-forward" size={16} color="#fff" />
      </TouchableOpacity>
    </View>
  );
}

const s = StyleSheet.create({
  empty: { padding: 20 },
  emptyTitle: { fontSize: 18, fontWeight: "800" },
  emptyBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 14, paddingVertical: 13, marginTop: 4 },
  emptyBtnText: { color: "#fff", fontSize: 15, fontWeight: "800" },
  hero: { borderRadius: 22, padding: 20, gap: 8, marginBottom: 16 },
  eyebrow: { color: WHITE_TEXT, fontSize: 11, fontWeight: "700", letterSpacing: 0.8 },
  heroTitle: { color: "#fff", fontSize: 22, fontWeight: "800", lineHeight: 27 },
  heroStats: { flexDirection: "row", gap: 8, marginTop: 8 },
  heroStat: { flex: 1, minWidth: 0, backgroundColor: WHITE_SOFT, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12 },
  heroStatValue: { color: "#fff", fontSize: 22, fontWeight: "800" },
  heroStatLabel: { color: WHITE_TEXT, fontSize: 11, fontWeight: "700", marginTop: 2 },

  card: { borderWidth: 1, borderRadius: 20, padding: 16, marginBottom: 12, gap: 12 },
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  iconSquare: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  headText: { flex: 1, minWidth: 0 },
  title: { fontSize: 16, fontWeight: "800" },
  date: { fontSize: 12, fontWeight: "600", marginTop: 2 },
  metrics: { flexDirection: "row", borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 10 },
  metric: { flex: 1, minWidth: 0, gap: 4, paddingHorizontal: 8 },
  metricDivider: { borderLeftWidth: StyleSheet.hairlineWidth },
  metricLabel: { fontSize: 11, fontWeight: "600" },
  metricValue: { fontSize: 13, fontWeight: "800", textTransform: "capitalize" },
  stars: { flexDirection: "row", gap: 1 },
  comment: { fontSize: 14, lineHeight: 20 },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  pill: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  pillText: { fontSize: 12, fontWeight: "700" },
});
