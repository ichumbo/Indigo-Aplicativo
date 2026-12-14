import { Ionicons } from "@expo/vector-icons";
import { memo } from "react";
import { Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { UserAvatar } from "@/components/user-avatar";
import { useAppTheme } from "@/hooks/use-app-theme";
import type { TrainerHomeStudentSummary } from "@/services/trainer-home-store";

type Tone = { label: string; color: string; icon: keyof typeof Ionicons.glyphMap };

const RED = "#EF4444";
const AMBER = "#F59E0B";
const GREEN = "#22C55E";
const GRAY = "#A1A1AA";

/** Status principal do aluno, na ordem de urgência. */
export function getStudentTone(s: TrainerHomeStudentSummary): Tone {
  if (s.hasPain) return { label: "Relato de dor", color: RED, icon: "alert-circle" };
  if (s.status === "inativo" || s.status === "encerrado" || s.status === "pausado")
    return { label: s.statusLabel || "Inativo", color: GRAY, icon: "pause-circle" };
  if (s.status === "aguardando_inicio") return { label: s.statusLabel || "Aguardando início", color: AMBER, icon: "hourglass-outline" };
  if (s.hasNoWorkout) return { label: "Sem treino", color: AMBER, icon: "barbell-outline" };
  if (s.hasWorkoutExpiring)
    return { label: `Treino vence ${s.workoutExpirationLabel}`.trim(), color: AMBER, icon: "time-outline" };
  if (s.hasAbsentRecently)
    return { label: `Parado · ${s.lastActivityLabel}`.trim(), color: AMBER, icon: "moon-outline" };
  if (s.hasFeedbackPending) return { label: "Feedback pendente", color: AMBER, icon: "chatbubble-ellipses-outline" };
  return { label: "Em dia", color: GREEN, icon: "checkmark-circle" };
}

type CardProps = {
  student: TrainerHomeStudentSummary;
  brandColor: string;
  onOpen: () => void;
  onMore: () => void;
};

export const StudentCard = memo(function StudentCard({ student, brandColor, onOpen, onMore }: CardProps) {
  const { theme } = useAppTheme();
  const tone = getStudentTone(student);
  const subtitle = [student.currentWorkoutName, student.objective].filter(Boolean)[0] || "Sem plano definido";

  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
    <TouchableOpacity
      onPress={onOpen}
      onLongPress={onMore}
      delayLongPress={300}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityLabel={`${student.name}, ${tone.label}`}
      accessibilityHint="Toque para abrir. Toque longo para ações rápidas."
      style={styles.mainArea}
    >
      <UserAvatar uri={student.avatar} name={student.name} size={46} />
      <View style={styles.body}>
        <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>
          {student.name}
        </Text>
        <Text style={[styles.sub, { color: theme.textSecondary }]} numberOfLines={1}>
          {subtitle}
        </Text>
        <View style={styles.metaRow}>
          <View style={[styles.tone, { backgroundColor: `${tone.color}1F` }]}>
            <Ionicons name={tone.icon} size={12} color={tone.color} />
            <Text style={[styles.toneText, { color: tone.color }]} numberOfLines={1}>
              {tone.label}
            </Text>
          </View>
          {student.pendingCount > 1 ? (
            <Text style={[styles.more, { color: theme.textMuted }]} numberOfLines={1}>
              +{student.pendingCount - 1} pend.
            </Text>
          ) : null}
        </View>
      </View>
    </TouchableOpacity>
      <TouchableOpacity
        onPress={onMore}
        hitSlop={10}
        activeOpacity={0.75}
        accessibilityRole="button"
        accessibilityLabel={`Ações para ${student.name}`}
        style={[styles.moreBtn, { backgroundColor: `${brandColor}1F` }]}
      >
        <Ionicons name="ellipsis-horizontal" size={18} color={brandColor} />
      </TouchableOpacity>
    </View>
  );
});

export type StudentQuickAction = {
  key: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
};

/** Folha de ações rápidas do aluno (mensagem, treino, avaliação...). */
export function StudentActionSheet({
  student,
  brandColor,
  actions,
  onClose,
}: {
  student: TrainerHomeStudentSummary | null;
  brandColor: string;
  actions: StudentQuickAction[];
  onClose: () => void;
}) {
  const { theme } = useAppTheme();
  return (
    <Modal visible={Boolean(student)} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable
          style={[styles.sheet, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
          onPress={(e) => e.stopPropagation()}
        >
          {student ? (
            <View style={styles.sheetHeader}>
              <UserAvatar uri={student.avatar} name={student.name} size={40} />
              <View style={styles.body}>
                <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>
                  {student.name}
                </Text>
                <Text style={[styles.sub, { color: theme.textSecondary }]} numberOfLines={1}>
                  {getStudentTone(student).label}
                </Text>
              </View>
            </View>
          ) : null}
          {actions.map((action) => (
            <TouchableOpacity
              key={action.key}
              style={[styles.action, { borderTopColor: theme.cardBorder }]}
              onPress={() => {
                onClose();
                action.onPress();
              }}
              activeOpacity={0.75}
              accessibilityRole="button"
            >
              <View style={[styles.actionIcon, { backgroundColor: `${brandColor}1F` }]}>
                <Ionicons name={action.icon} size={17} color={brandColor} />
              </View>
              <Text style={[styles.actionText, { color: theme.text }]}>{action.label}</Text>
              <Ionicons name="chevron-forward" size={16} color={theme.textMuted} />
            </TouchableOpacity>
          ))}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  mainArea: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 12 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 20,
    borderWidth: 1,
    marginBottom: 10,
  },
  body: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontSize: 16, fontWeight: "800" },
  sub: { fontSize: 13 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4 },
  tone: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    height: 22,
    borderRadius: 999,
    flexShrink: 1,
  },
  toneText: { fontSize: 11, fontWeight: "800", flexShrink: 1 },
  more: { fontSize: 11, fontWeight: "600" },
  moreBtn: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "flex-end", padding: 12 },
  sheet: { borderRadius: 22, borderWidth: 1, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8 },
  sheetHeader: { flexDirection: "row", alignItems: "center", gap: 12, paddingBottom: 12 },
  action: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderTopWidth: 1 },
  actionIcon: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  actionText: { flex: 1, fontSize: 15, fontWeight: "700" },
});
