import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SYSTEM_EXERCISES } from "@/services/exercise-store";
import {
  DURATION_OPTIONS,
  EQUIPMENT_OPTIONS,
  FOCUS_ITEMS,
  FREQUENCY_OPTIONS,
  LEVEL_OPTIONS,
  MUSCLE_GROUP_OPTIONS,
  TECHNIQUE_OPTIONS,
  createExerciseId,
  normalizeText,
  type TemplateExercise,
  type WorkoutTemplate,
} from "./template-data";

type Tab = "general" | "exercises" | "questions";

type Props = {
  visible: boolean;
  draft: WorkoutTemplate;
  isExisting: boolean;
  color: string;
  onChange: (draft: WorkoutTemplate) => void;
  onClose: () => void;
  onSave: () => void;
  onDelete: (template: WorkoutTemplate) => void;
};

const TABS: { id: Tab; label: string }[] = [
  { id: "general", label: "Geral" },
  { id: "exercises", label: "Exercícios" },
  { id: "questions", label: "Pós-treino" },
];

/** Editor completo do modelo: dados gerais, grade de exercícios e perguntas pós-treino. */
export function TemplateEditorSheet({ visible, draft, isExisting, color, onChange, onClose, onSave, onDelete }: Props) {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>("general");
  const [catalogQuery, setCatalogQuery] = useState("");
  const [newQuestion, setNewQuestion] = useState("");
  const exercises = draft.exercises ?? [];
  const questions = draft.postWorkoutQuestions ?? { askRpe: true, askPain: true, askNotes: true, customQuestions: [] };

  const catalogResults = useMemo(() => {
    const q = normalizeText(catalogQuery);
    if (q.length < 2) return [];
    return SYSTEM_EXERCISES.filter((item) => normalizeText(item.name).includes(q)).slice(0, 6);
  }, [catalogQuery]);

  const set = (patch: Partial<WorkoutTemplate>) => onChange({ ...draft, ...patch });
  const toggleIn = (list: string[] | undefined, value: string) =>
    (list ?? []).includes(value) ? (list ?? []).filter((v) => v !== value) : [...(list ?? []), value];

  const updateExercise = (id: string, patch: Partial<TemplateExercise>) =>
    set({ exercises: exercises.map((ex) => (ex.id === id ? { ...ex, ...patch } : ex)) });
  const removeExercise = (id: string) => set({ exercises: exercises.filter((ex) => ex.id !== id) });
  const moveExercise = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= exercises.length) return;
    const next = [...exercises];
    [next[index], next[target]] = [next[target], next[index]];
    set({ exercises: next });
  };
  const addExercise = (name: string, muscleGroup = "Geral", videoUrl?: string) => {
    if (!name.trim()) return;
    set({
      exercises: [
        ...exercises,
        {
          id: createExerciseId(),
          name: name.trim(),
          muscleGroup,
          sets: 3,
          reps: "10 - 12",
          load: "",
          restSeconds: 60,
          technique: "Normal",
          videoUrl,
          notes: "",
        },
      ],
    });
    setCatalogQuery("");
  };
  const updateQuestions = (patch: Partial<typeof questions>) => set({ postWorkoutQuestions: { ...questions, ...patch } });

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 14) }]}>
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle} numberOfLines={1}>
              {isExisting ? "Editar modelo" : "Novo modelo"}
            </Text>
            <TouchableOpacity activeOpacity={0.75} onPress={onClose} style={styles.closeButton} accessibilityLabel="Fechar">
              <Ionicons name="close" size={20} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <View style={styles.tabs}>
            {TABS.map((item) => {
              const active = tab === item.id;
              return (
                <TouchableOpacity
                  key={item.id}
                  activeOpacity={0.75}
                  onPress={() => setTab(item.id)}
                  style={[styles.tab, active && { backgroundColor: color, borderColor: color }]}
                >
                  <Text style={[styles.tabText, active && styles.tabTextActive]} numberOfLines={1}>
                    {item.label}
                    {item.id === "exercises" ? ` (${exercises.length})` : ""}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} keyboardShouldPersistTaps="handled">
            {tab === "general" ? (
              <>
                <Field label="Nome do modelo">
                  <TextInput
                    style={styles.input}
                    value={draft.name}
                    onChangeText={(name) => set({ name })}
                    placeholder="Ex.: Hipertrofia A — Superiores"
                    placeholderTextColor="#666"
                  />
                </Field>
                <Field label="Descrição">
                  <TextInput
                    style={[styles.input, styles.multiline]}
                    value={draft.description}
                    onChangeText={(description) => set({ description })}
                    placeholder="Para quem é e como progredir"
                    placeholderTextColor="#666"
                    multiline
                  />
                </Field>
                <Field label="Objetivo">
                  <PillWrap options={FOCUS_ITEMS.map((f) => f.id)} labels={FOCUS_ITEMS.map((f) => f.label)} isActive={(v) => draft.focus === v} onPress={(focus) => set({ focus })} color={color} />
                </Field>
                <Field label="Nível">
                  <PillWrap options={LEVEL_OPTIONS} isActive={(v) => draft.level === v} onPress={(level) => set({ level })} color={color} />
                </Field>
                <Field label="Frequência">
                  <PillWrap options={FREQUENCY_OPTIONS} isActive={(v) => draft.sessions === v} onPress={(sessions) => set({ sessions })} color={color} />
                </Field>
                <Field label="Duração">
                  <PillWrap options={DURATION_OPTIONS} isActive={(v) => draft.estimatedDuration === v} onPress={(estimatedDuration) => set({ estimatedDuration })} color={color} />
                </Field>
                <Field label="Grupos musculares">
                  <PillWrap
                    options={MUSCLE_GROUP_OPTIONS}
                    isActive={(v) => (draft.muscleGroups ?? []).includes(v)}
                    onPress={(v) => set({ muscleGroups: toggleIn(draft.muscleGroups, v) })}
                    color={color}
                  />
                </Field>
                <Field label="Equipamentos">
                  <PillWrap
                    options={EQUIPMENT_OPTIONS}
                    isActive={(v) => (draft.equipments ?? []).includes(v)}
                    onPress={(v) => set({ equipments: toggleIn(draft.equipments, v) })}
                    color={color}
                  />
                </Field>
                <Field label="Aquecimento e mobilidade">
                  <TextInput
                    style={[styles.input, styles.multiline]}
                    value={draft.warmupInstructions}
                    onChangeText={(warmupInstructions) => set({ warmupInstructions })}
                    placeholder="Ex.: 5 min de bike + mobilidade de ombro"
                    placeholderTextColor="#666"
                    multiline
                  />
                </Field>
                <Field label="Vídeo de orientação (opcional)">
                  <TextInput
                    style={styles.input}
                    value={draft.videoTitle}
                    onChangeText={(videoTitle) => set({ videoTitle })}
                    placeholder="Título do vídeo"
                    placeholderTextColor="#666"
                  />
                  <TextInput
                    style={[styles.input, { marginTop: 8 }]}
                    value={draft.videoUrl}
                    onChangeText={(videoUrl) => set({ videoUrl })}
                    placeholder="https://youtube.com/..."
                    placeholderTextColor="#666"
                    autoCapitalize="none"
                    keyboardType="url"
                  />
                </Field>
              </>
            ) : null}

            {tab === "exercises" ? (
              <>
                <Field label="Adicionar exercício">
                  <View style={styles.searchRow}>
                    <Ionicons name="search-outline" size={17} color={color} />
                    <TextInput
                      style={styles.searchInput}
                      value={catalogQuery}
                      onChangeText={setCatalogQuery}
                      placeholder="Buscar no catálogo ou digitar nome"
                      placeholderTextColor="#666"
                      onSubmitEditing={() => addExercise(catalogQuery)}
                      returnKeyType="done"
                    />
                  </View>
                  {catalogResults.map((item) => (
                    <TouchableOpacity
                      key={item.id}
                      activeOpacity={0.75}
                      style={styles.catalogRow}
                      onPress={() => addExercise(item.name, item.category, item.videoUrl)}
                    >
                      <Ionicons name="add-circle-outline" size={18} color={color} />
                      <Text style={styles.catalogName} numberOfLines={1}>
                        {item.name}
                      </Text>
                      <Text style={styles.catalogGroup} numberOfLines={1}>
                        {item.category}
                      </Text>
                    </TouchableOpacity>
                  ))}
                  {catalogQuery.trim().length >= 2 ? (
                    <TouchableOpacity activeOpacity={0.75} style={styles.catalogRow} onPress={() => addExercise(catalogQuery)}>
                      <Ionicons name="create-outline" size={18} color={color} />
                      <Text style={styles.catalogName} numberOfLines={1}>
                        Adicionar “{catalogQuery.trim()}”
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </Field>

                {exercises.length === 0 ? (
                  <Text style={styles.hint}>Nenhum exercício ainda. Busque acima para montar a grade.</Text>
                ) : null}

                {exercises.map((ex, index) => (
                  <View key={ex.id} style={styles.exerciseCard}>
                    <View style={styles.exerciseHead}>
                      <Text style={[styles.exerciseIndex, { color }]}>{String(index + 1).padStart(2, "0")}</Text>
                      <TextInput
                        style={styles.exerciseName}
                        value={ex.name}
                        onChangeText={(name) => updateExercise(ex.id, { name })}
                        placeholderTextColor="#666"
                      />
                      <TouchableOpacity activeOpacity={0.75} onPress={() => moveExercise(index, -1)} style={styles.smallIcon} accessibilityLabel="Mover para cima">
                        <Ionicons name="arrow-up" size={15} color="#A1A1AA" />
                      </TouchableOpacity>
                      <TouchableOpacity activeOpacity={0.75} onPress={() => moveExercise(index, 1)} style={styles.smallIcon} accessibilityLabel="Mover para baixo">
                        <Ionicons name="arrow-down" size={15} color="#A1A1AA" />
                      </TouchableOpacity>
                      <TouchableOpacity activeOpacity={0.75} onPress={() => removeExercise(ex.id)} style={styles.smallIcon} accessibilityLabel="Remover exercício">
                        <Ionicons name="trash-outline" size={15} color="#A1A1AA" />
                      </TouchableOpacity>
                    </View>
                    <View style={styles.specGrid}>
                      <SpecInput label="Séries" value={String(ex.sets)} keyboardType="number-pad" onChange={(v) => updateExercise(ex.id, { sets: Math.max(1, Number(v.replace(/\D/g, "")) || 1) })} />
                      <SpecInput label="Reps" value={ex.reps} onChange={(reps) => updateExercise(ex.id, { reps })} />
                      <SpecInput label="Carga" value={ex.load ?? ""} onChange={(load) => updateExercise(ex.id, { load })} />
                      <SpecInput label="Desc. (s)" value={ex.restSeconds ? String(ex.restSeconds) : ""} keyboardType="number-pad" onChange={(v) => updateExercise(ex.id, { restSeconds: Number(v.replace(/\D/g, "")) || undefined })} />
                    </View>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.techRow}>
                      {TECHNIQUE_OPTIONS.map((tech) => {
                        const active = (ex.technique ?? "Normal") === tech;
                        return (
                          <TouchableOpacity
                            key={tech}
                            activeOpacity={0.75}
                            onPress={() => updateExercise(ex.id, { technique: tech })}
                            style={[styles.pillSmall, active && { backgroundColor: `${color}1F`, borderColor: color }]}
                          >
                            <Text style={[styles.pillSmallText, active && { color: "#FFFFFF" }]}>{tech}</Text>
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>
                    <TextInput
                      style={[styles.input, styles.inputSmall]}
                      value={ex.notes}
                      onChangeText={(notes) => updateExercise(ex.id, { notes })}
                      placeholder="Observação (opcional)"
                      placeholderTextColor="#666"
                    />
                    <TextInput
                      style={[styles.input, styles.inputSmall]}
                      value={ex.videoUrl}
                      onChangeText={(videoUrl) => updateExercise(ex.id, { videoUrl })}
                      placeholder="Link do vídeo (opcional)"
                      placeholderTextColor="#666"
                      autoCapitalize="none"
                    />
                  </View>
                ))}
              </>
            ) : null}

            {tab === "questions" ? (
              <>
                <ToggleRow label="Perguntar esforço (RPE)" value={questions.askRpe} onChange={(askRpe) => updateQuestions({ askRpe })} color={color} />
                <ToggleRow label="Perguntar sobre dor" value={questions.askPain} onChange={(askPain) => updateQuestions({ askPain })} color={color} />
                <ToggleRow label="Campo de observações" value={questions.askNotes} onChange={(askNotes) => updateQuestions({ askNotes })} color={color} />
                <Field label="Perguntas personalizadas">
                  {questions.customQuestions.map((q, idx) => (
                    <View key={`${q}-${idx}`} style={styles.questionRow}>
                      <Text style={styles.questionText}>{q}</Text>
                      <TouchableOpacity
                        activeOpacity={0.75}
                        onPress={() => updateQuestions({ customQuestions: questions.customQuestions.filter((_, i) => i !== idx) })}
                        accessibilityLabel="Remover pergunta"
                        style={styles.smallIcon}
                      >
                        <Ionicons name="close" size={15} color="#A1A1AA" />
                      </TouchableOpacity>
                    </View>
                  ))}
                  <View style={styles.searchRow}>
                    <TextInput
                      style={styles.searchInput}
                      value={newQuestion}
                      onChangeText={setNewQuestion}
                      placeholder="Ex.: Sentiu tontura?"
                      placeholderTextColor="#666"
                    />
                    <TouchableOpacity
                      activeOpacity={0.75}
                      onPress={() => {
                        if (!newQuestion.trim()) return;
                        updateQuestions({ customQuestions: [...questions.customQuestions, newQuestion.trim()] });
                        setNewQuestion("");
                      }}
                      accessibilityLabel="Adicionar pergunta"
                    >
                      <Ionicons name="add-circle" size={24} color={color} />
                    </TouchableOpacity>
                  </View>
                </Field>
              </>
            ) : null}
          </ScrollView>

          <View style={styles.footer}>
            {isExisting ? (
              <TouchableOpacity activeOpacity={0.75} style={styles.deleteButton} onPress={() => onDelete(draft)} accessibilityLabel="Excluir modelo">
                <Ionicons name="trash-outline" size={18} color="#EF4444" />
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity activeOpacity={0.75} style={[styles.saveButton, { backgroundColor: color }]} onPress={onSave}>
              <Ionicons name="checkmark" size={18} color="#FFFFFF" />
              <Text style={styles.saveText}>{isExisting ? "Salvar alterações" : "Criar modelo"}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      {children}
    </View>
  );
}

function PillWrap({
  options,
  labels,
  isActive,
  onPress,
  color,
}: {
  options: string[];
  labels?: string[];
  isActive: (value: string) => boolean;
  onPress: (value: string) => void;
  color: string;
}) {
  return (
    <View style={styles.pillWrap}>
      {options.map((option, idx) => {
        const active = isActive(option);
        return (
          <TouchableOpacity
            key={option}
            activeOpacity={0.75}
            onPress={() => onPress(option)}
            style={[styles.pill, active && { backgroundColor: color, borderColor: color }]}
          >
            <Text style={[styles.pillText, active && styles.pillTextActive]}>{labels?.[idx] ?? option}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

function SpecInput({
  label,
  value,
  onChange,
  keyboardType,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  keyboardType?: "number-pad";
}) {
  return (
    <View style={styles.specCell}>
      <Text style={styles.specLabel} numberOfLines={1}>
        {label}
      </Text>
      <TextInput style={styles.specInput} value={value} onChangeText={onChange} keyboardType={keyboardType} placeholderTextColor="#666" />
    </View>
  );
}

function ToggleRow({ label, value, onChange, color }: { label: string; value: boolean; onChange: (v: boolean) => void; color: string }) {
  return (
    <View style={styles.toggleRow}>
      <Text style={styles.toggleText}>{label}</Text>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: color, false: "#333" }} thumbColor="#FFFFFF" />
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.7)", justifyContent: "flex-end" },
  sheet: {
    backgroundColor: "#121212",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: 1,
    borderColor: "#262626",
    maxHeight: "92%",
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
  },
  sheetHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 18, paddingTop: 18, gap: 12 },
  sheetTitle: { color: "#FFFFFF", fontSize: 19, fontWeight: "800", flex: 1 },
  closeButton: { width: 36, height: 36, borderRadius: 999, backgroundColor: "#1E1E1E", alignItems: "center", justifyContent: "center" },
  tabs: { flexDirection: "row", gap: 8, paddingHorizontal: 18, marginTop: 14 },
  tab: { flex: 1, height: 36, borderRadius: 999, borderWidth: 1, borderColor: "#262626", alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  tabText: { color: "#A1A1AA", fontSize: 12.5, fontWeight: "700" },
  tabTextActive: { color: "#FFFFFF" },
  body: { flexGrow: 0 },
  bodyContent: { padding: 18, gap: 16 },
  field: { gap: 8 },
  fieldLabel: { color: "#A1A1AA", fontSize: 12, fontWeight: "800", letterSpacing: 0.4, textTransform: "uppercase" },
  input: {
    backgroundColor: "#0E0E0E",
    borderWidth: 1,
    borderColor: "#262626",
    borderRadius: 14,
    color: "#FFFFFF",
    fontSize: 14,
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === "ios" ? 12 : 9,
  },
  inputSmall: { marginTop: 8, fontSize: 13, paddingVertical: Platform.OS === "ios" ? 9 : 7 },
  multiline: { minHeight: 72, textAlignVertical: "top" },
  pillWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  pill: { borderRadius: 999, borderWidth: 1, borderColor: "#262626", paddingHorizontal: 13, height: 34, justifyContent: "center" },
  pillText: { color: "#D4D4D8", fontSize: 13, fontWeight: "700" },
  pillTextActive: { color: "#FFFFFF" },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#0E0E0E",
    borderWidth: 1,
    borderColor: "#262626",
    borderRadius: 14,
    paddingHorizontal: 12,
    minHeight: 46,
  },
  searchInput: { flex: 1, color: "#FFFFFF", fontSize: 14, paddingVertical: 8 },
  catalogRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, paddingHorizontal: 4 },
  catalogName: { color: "#FFFFFF", fontSize: 14, fontWeight: "700", flex: 1 },
  catalogGroup: { color: "#71717A", fontSize: 12, maxWidth: "35%" },
  hint: { color: "#71717A", fontSize: 13 },
  exerciseCard: { backgroundColor: "#0E0E0E", borderRadius: 18, borderWidth: 1, borderColor: "#1F1F1F", padding: 12 },
  exerciseHead: { flexDirection: "row", alignItems: "center", gap: 4 },
  exerciseIndex: { fontSize: 12, fontWeight: "800", width: 22 },
  exerciseName: { flex: 1, minWidth: 0, color: "#FFFFFF", fontSize: 14.5, fontWeight: "800", paddingVertical: 4 },
  smallIcon: { width: 30, height: 30, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  specGrid: { flexDirection: "row", gap: 6, marginTop: 8 },
  specCell: { flex: 1, minWidth: 0 },
  specLabel: { color: "#71717A", fontSize: 10.5, fontWeight: "800", marginBottom: 4 },
  specInput: {
    backgroundColor: "#161616",
    borderRadius: 10,
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
    paddingHorizontal: 8,
    paddingVertical: Platform.OS === "ios" ? 8 : 6,
  },
  techRow: { gap: 6, paddingTop: 10 },
  pillSmall: { borderRadius: 999, borderWidth: 1, borderColor: "#262626", paddingHorizontal: 10, height: 28, justifyContent: "center" },
  pillSmallText: { color: "#A1A1AA", fontSize: 11.5, fontWeight: "700" },
  toggleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, backgroundColor: "#0E0E0E", borderRadius: 14, paddingHorizontal: 14, minHeight: 52 },
  toggleText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700", flex: 1 },
  questionRow: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#0E0E0E", borderRadius: 12, paddingLeft: 12 },
  questionText: { color: "#FFFFFF", fontSize: 13.5, flex: 1 },
  footer: { flexDirection: "row", gap: 10, paddingHorizontal: 18, paddingTop: 12, borderTopWidth: 1, borderTopColor: "#1F1F1F" },
  deleteButton: { width: 50, height: 50, borderRadius: 999, borderWidth: 1, borderColor: "#3A1A1A", alignItems: "center", justifyContent: "center" },
  saveButton: { flex: 1, height: 50, borderRadius: 999, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  saveText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
});
