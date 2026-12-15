import { Ionicons } from "@expo/vector-icons";
import { memo } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

import type { ThemeColors } from "@/services/theme-store";
import { getFocusIcon, type IoniconName, type WorkoutTemplate } from "./template-data";

type Props = {
  template: WorkoutTemplate;
  usageCount: number;
  expanded: boolean;
  color: string;
  theme: ThemeColors;
  onToggle: (id: string) => void;
  onApply: (template: WorkoutTemplate) => void;
  onDuplicate: (template: WorkoutTemplate) => void;
  onEdit: (template: WorkoutTemplate) => void;
  onDelete: (template: WorkoutTemplate) => void;
  onPdf: (template: WorkoutTemplate) => void;
  onOpenVideo: (url?: string) => void;
};

function TemplateCardBase({
  template,
  usageCount,
  expanded,
  color,
  theme,
  onToggle,
  onApply,
  onDuplicate,
  onEdit,
  onDelete,
  onPdf,
  onOpenVideo,
}: Props) {
  const exercises = template.exercises ?? [];
  const preview = expanded ? exercises : exercises.slice(0, 3);

  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
      <TouchableOpacity
        activeOpacity={0.75}
        onPress={() => onToggle(template.id)}
        accessibilityRole="button"
        accessibilityLabel={`${expanded ? "Recolher" : "Ver"} prévia de ${template.name}`}
      >
        <View style={styles.head}>
          <View style={[styles.iconSquare, { backgroundColor: `${color}1F` }]}>
            <Ionicons name={getFocusIcon(template.focus)} size={17} color={color} />
          </View>
          <View style={styles.headCopy}>
            <Text style={[styles.title, { color: theme.text }]} numberOfLines={2}>
              {template.name || "Modelo sem nome"}
            </Text>
            <Text style={[styles.meta, { color: theme.textSecondary }]} numberOfLines={1}>
              {template.focus} · {template.level}
            </Text>
          </View>
          <Ionicons name={expanded ? "chevron-up" : "chevron-down"} size={18} color={theme.textMuted} />
        </View>

        <View style={styles.statsRow}>
          <Stat icon="calendar-outline" label={template.sessions || "Livre"} theme={theme} />
          <Stat icon="barbell-outline" label={`${exercises.length} exerc.`} theme={theme} />
          {template.estimatedDuration ? <Stat icon="time-outline" label={template.estimatedDuration} theme={theme} /> : null}
          <Stat
            icon="people-outline"
            label={usageCount ? `${usageCount} ${usageCount === 1 ? "aluno" : "alunos"}` : "Sem uso"}
            theme={theme}
            highlight={usageCount > 0 ? color : undefined}
          />
        </View>

        {template.description ? (
          <Text style={[styles.description, { color: theme.textSecondary }]} numberOfLines={expanded ? undefined : 2}>
            {template.description}
          </Text>
        ) : null}

        {preview.length ? (
          <View style={styles.exerciseBlock}>
            {preview.map((ex, idx) => (
              <View key={ex.id || idx} style={styles.exerciseRow}>
                <Text style={[styles.exerciseIndex, { color }]}>{String(idx + 1).padStart(2, "0")}</Text>
                <View style={styles.exerciseCopy}>
                  <Text style={styles.exerciseName} numberOfLines={1}>
                    {ex.name}
                  </Text>
                  <Text style={styles.exerciseSpec} numberOfLines={expanded ? 3 : 1}>
                    {ex.sets}x {ex.reps}
                    {ex.load ? ` · ${ex.load}` : ""}
                    {ex.restSeconds ? ` · ${ex.restSeconds}s` : ""}
                    {expanded && ex.technique && ex.technique !== "Normal" ? ` · ${ex.technique}` : ""}
                    {expanded && ex.notes ? `\n${ex.notes}` : ""}
                  </Text>
                </View>
                {expanded && ex.videoUrl ? (
                  <TouchableOpacity
                    activeOpacity={0.75}
                    onPress={() => onOpenVideo(ex.videoUrl)}
                    style={styles.videoMini}
                    accessibilityLabel={`Ver vídeo de ${ex.name}`}
                  >
                    <Ionicons name="play" size={13} color={color} />
                  </TouchableOpacity>
                ) : null}
              </View>
            ))}
            {!expanded && exercises.length > 3 ? (
              <Text style={[styles.more, { color: theme.textMuted }]}>+{exercises.length - 3} exercícios · toque para ver tudo</Text>
            ) : null}
          </View>
        ) : (
          <Text style={[styles.more, { color: theme.textMuted, marginTop: 12 }]}>Sem exercícios ainda. Toque em Editar para montar.</Text>
        )}
      </TouchableOpacity>

      {expanded ? (
        <View style={styles.extraBlock}>
          {template.warmupInstructions ? (
            <Text style={styles.extraText}>
              <Text style={[styles.extraLabel, { color: theme.text }]}>Aquecimento: </Text>
              {template.warmupInstructions}
            </Text>
          ) : null}
          {template.videoUrl ? (
            <TouchableOpacity activeOpacity={0.75} style={styles.extraVideo} onPress={() => onOpenVideo(template.videoUrl)}>
              <Ionicons name="play-circle-outline" size={18} color={color} />
              <Text style={[styles.extraVideoText, { color: theme.text }]} numberOfLines={1}>
                {template.videoTitle || "Vídeo de orientação"}
              </Text>
            </TouchableOpacity>
          ) : null}
          {template.postWorkoutQuestions ? (
            <Text style={styles.extraText}>
              <Text style={[styles.extraLabel, { color: theme.text }]}>Pós-treino: </Text>
              {[
                template.postWorkoutQuestions.askRpe ? "esforço (RPE)" : "",
                template.postWorkoutQuestions.askPain ? "dor" : "",
                template.postWorkoutQuestions.askNotes ? "observações" : "",
                ...template.postWorkoutQuestions.customQuestions,
              ]
                .filter(Boolean)
                .join(", ") || "sem perguntas"}
            </Text>
          ) : null}
        </View>
      ) : null}

      <View style={styles.actions}>
        <TouchableOpacity
          activeOpacity={0.75}
          style={[styles.applyButton, { backgroundColor: color }]}
          onPress={() => onApply(template)}
          accessibilityLabel={`Aplicar ${template.name} a alunos`}
        >
          <Ionicons name="paper-plane-outline" size={15} color="#FFFFFF" />
          <Text style={styles.applyText} numberOfLines={1}>
            Aplicar
          </Text>
        </TouchableOpacity>
        <IconButton icon="copy-outline" label="Duplicar modelo" onPress={() => onDuplicate(template)} theme={theme} />
        <IconButton icon="create-outline" label="Editar modelo" onPress={() => onEdit(template)} theme={theme} />
        <IconButton icon="document-text-outline" label="Exportar PDF do modelo" onPress={() => onPdf(template)} theme={theme} />
        <IconButton icon="trash-outline" label="Excluir modelo" onPress={() => onDelete(template)} theme={theme} />
      </View>
    </View>
  );
}

export const TemplateCard = memo(TemplateCardBase);

function Stat({ icon, label, theme, highlight }: { icon: IoniconName; label: string; theme: ThemeColors; highlight?: string }) {
  return (
    <View style={styles.stat}>
      <Ionicons name={icon} size={13} color={highlight ?? theme.textMuted} />
      <Text style={[styles.statText, { color: highlight ?? theme.textSecondary }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

function IconButton({
  icon,
  label,
  onPress,
  theme,
}: {
  icon: IoniconName;
  label: string;
  onPress: () => void;
  theme: ThemeColors;
}) {
  return (
    <TouchableOpacity
      activeOpacity={0.75}
      onPress={onPress}
      style={[styles.iconButton, { borderColor: theme.cardBorder }]}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
    >
      <Ionicons name={icon} size={17} color={theme.textSecondary} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, borderWidth: 1, padding: 16 },
  head: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  iconSquare: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  headCopy: { flex: 1, minWidth: 0 },
  title: { fontSize: 16, fontWeight: "800", letterSpacing: -0.2, lineHeight: 21 },
  meta: { fontSize: 12.5, fontWeight: "600", marginTop: 2 },
  statsRow: { flexDirection: "row", flexWrap: "wrap", columnGap: 14, rowGap: 6, marginTop: 12 },
  stat: { flexDirection: "row", alignItems: "center", gap: 5, maxWidth: "100%" },
  statText: { fontSize: 12, fontWeight: "700", flexShrink: 1 },
  description: { fontSize: 13, lineHeight: 18, marginTop: 10 },
  exerciseBlock: { marginTop: 12, backgroundColor: "#0E0E0E", borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 },
  exerciseRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6 },
  exerciseIndex: { fontSize: 12, fontWeight: "800", width: 20 },
  exerciseCopy: { flex: 1, minWidth: 0 },
  exerciseName: { color: "#FFFFFF", fontSize: 13.5, fontWeight: "700" },
  exerciseSpec: { color: "#A1A1AA", fontSize: 12, marginTop: 1, lineHeight: 16 },
  videoMini: { width: 28, height: 28, borderRadius: 999, backgroundColor: "#1A1A1A", alignItems: "center", justifyContent: "center" },
  more: { fontSize: 12, fontWeight: "600", paddingVertical: 4 },
  extraBlock: { gap: 8, marginTop: 10 },
  extraText: { color: "#A1A1AA", fontSize: 12.5, lineHeight: 18 },
  extraLabel: { fontWeight: "800" },
  extraVideo: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#0E0E0E", borderRadius: 12, paddingHorizontal: 12, height: 40 },
  extraVideoText: { fontSize: 13, fontWeight: "700", flex: 1 },
  actions: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 14 },
  applyButton: {
    flex: 1,
    minWidth: 0,
    height: 42,
    borderRadius: 999,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 10,
  },
  applyText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  iconButton: { width: 42, height: 42, borderRadius: 999, borderWidth: 1, alignItems: "center", justifyContent: "center" },
});
