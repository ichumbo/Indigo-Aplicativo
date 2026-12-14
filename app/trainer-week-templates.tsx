import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";

import { StandardScreenHeader } from "@/components/StandardScreenHeader";
import { Enter } from "@/components/ui/enter";
import { PressableScale } from "@/components/ui/pressable-scale";
import { radius, space, type } from "@/constants/design";
import { useResponsiveLayout } from "@/constants/responsive";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useCurrentSession } from "@/hooks/use-current-session";
import { getTrainerHomeDashboard, type TrainerHomeStudentSummary } from "@/services/trainer-home-store";
import {
  type StudentGroup,
  type WeekTemplate,
  applyWeekTemplateToStudents,
  deleteWeekTemplate,
  findStudentsWithExistingWorkouts,
  listStudentGroups,
  listWeekTemplates,
  saveWeekTemplateFromStudent,
  studentMatchesGroup,
} from "@/services/week-template-store";

type Mode = "list" | "create" | "apply";

export default function TrainerWeekTemplatesScreen() {
  const layout = useResponsiveLayout();
  const { theme } = useAppTheme();
  const { session } = useCurrentSession();
  const trainerId = session?.user.id;

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [templates, setTemplates] = useState<WeekTemplate[]>([]);
  const [students, setStudents] = useState<TrainerHomeStudentSummary[]>([]);
  const [groups, setGroups] = useState<StudentGroup[]>([]);
  const [mode, setMode] = useState<Mode>("list");

  // criar
  const [sourceId, setSourceId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [includeStrength, setIncludeStrength] = useState(true);
  const [includeAerobic, setIncludeAerobic] = useState(true);

  // aplicar
  const [activeTemplate, setActiveTemplate] = useState<WeekTemplate | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    if (!trainerId) return;
    try {
      const [list, dashboard, savedGroups] = await Promise.all([
        listWeekTemplates(trainerId),
        getTrainerHomeDashboard(trainerId),
        listStudentGroups(trainerId),
      ]);
      setTemplates(list);
      setStudents([...dashboard.students].sort((a, b) => a.name.localeCompare(b.name)));
      setGroups(savedGroups);
    } catch {
      Alert.alert("Erro", "Não foi possível carregar os modelos.");
    } finally {
      setLoading(false);
    }
  }, [trainerId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? students.filter((s) => s.name.toLowerCase().includes(q)) : students;
  }, [search, students]);

  const resetCreate = () => {
    setSourceId(null);
    setName("");
    setIncludeStrength(true);
    setIncludeAerobic(true);
  };

  const handleCreate = async () => {
    if (!trainerId || !sourceId) return;
    const source = students.find((s) => s.id === sourceId);
    if (!includeStrength && !includeAerobic) {
      Alert.alert("Escolha o conteúdo", "Inclua musculação, aeróbio ou ambos.");
      return;
    }
    setBusy(true);
    try {
      await saveWeekTemplateFromStudent({
        trainerId,
        studentId: sourceId,
        studentName: source?.name,
        name: name || `Semana de ${source?.name ?? "aluno"}`,
        includeStrength,
        includeAerobic,
      });
      resetCreate();
      setMode("list");
      await load();
    } catch (error) {
      Alert.alert("Não foi possível salvar", error instanceof Error ? error.message : "Tente novamente.");
    } finally {
      setBusy(false);
    }
  };

  const toggleStudent = (id: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectGroup = (group: StudentGroup) => {
    setSelected((current) => {
      const next = new Set(current);
      students.filter((s) => studentMatchesGroup(s, group)).forEach((s) => next.add(s.id));
      return next;
    });
  };

  const runApply = async (template: WeekTemplate, ids: string[], confirmed: string[]) => {
    setBusy(true);
    try {
      const targets = students.filter((s) => ids.includes(s.id)).map((s) => ({ id: s.id, name: s.name }));
      const result = await applyWeekTemplateToStudents(template, targets, { confirmedStudentIds: confirmed });
      const parts = [`Aplicado a ${result.applied.length} aluno(s).`];
      if (result.needsConfirmation.length) parts.push(`${result.needsConfirmation.length} mantido(s) sem alteração.`);
      if (result.failed.length) parts.push(`${result.failed.length} com erro.`);
      Alert.alert("Modelo aplicado", parts.join(" "));
      setSelected(new Set());
      setMode("list");
    } catch {
      Alert.alert("Erro", "Não foi possível aplicar o modelo.");
    } finally {
      setBusy(false);
    }
  };

  const handleApply = async () => {
    if (!trainerId || !activeTemplate || selected.size === 0) return;
    const ids = [...selected];
    setBusy(true);
    let withWorkout: string[] = [];
    try {
      withWorkout = activeTemplate.sessions.length ? await findStudentsWithExistingWorkouts(trainerId, ids) : [];
    } finally {
      setBusy(false);
    }
    if (!withWorkout.length) {
      await runApply(activeTemplate, ids, []);
      return;
    }
    const names = students
      .filter((s) => withWorkout.includes(s.id))
      .map((s) => s.name)
      .slice(0, 5)
      .join(", ");
    Alert.alert(
      "Alunos já têm treino",
      `${withWorkout.length} aluno(s) já têm treino ativo (${names}${withWorkout.length > 5 ? "..." : ""}). Os treinos atuais não são apagados; o modelo entra como treinos novos.`,
      [
        { text: "Cancelar", style: "cancel" },
        { text: "Só alunos sem treino", onPress: () => void runApply(activeTemplate, ids, []) },
        { text: "Aplicar a todos", onPress: () => void runApply(activeTemplate, ids, withWorkout) },
      ],
    );
  };

  const confirmDelete = (template: WeekTemplate) => {
    if (!trainerId) return;
    Alert.alert("Excluir modelo", `Excluir "${template.name}"? Os treinos já aplicados aos alunos continuam.`, [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Excluir",
        style: "destructive",
        onPress: async () => {
          await deleteWeekTemplate(trainerId, template.id);
          await load();
        },
      },
    ]);
  };

  const cardStyle = [styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }];

  const renderStudentRow = (student: TrainerHomeStudentSummary, checked: boolean, onPress: () => void) => (
    <Pressable
      key={student.id}
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      style={[styles.studentRow, { borderColor: theme.cardBorder }]}
    >
      <Ionicons
        name={checked ? "checkmark-circle" : "ellipse-outline"}
        size={22}
        color={checked ? theme.primary : theme.textMuted}
      />
      <View style={{ flex: 1 }}>
        <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>
          {student.name}
        </Text>
        <Text style={[styles.caption, { color: theme.textSecondary }]} numberOfLines={1}>
          {student.currentWorkoutName || "Sem treino"}
        </Text>
      </View>
    </Pressable>
  );

  const searchField = (
    <TextInput
      value={search}
      onChangeText={setSearch}
      placeholder="Buscar aluno"
      placeholderTextColor={theme.textMuted}
      style={[styles.input, { color: theme.text, borderColor: theme.cardBorder, backgroundColor: theme.surface }]}
    />
  );

  const primaryButton = (label: string, onPress: () => void, disabled: boolean) => (
    <PressableScale
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      style={[styles.primary, { backgroundColor: theme.primary, opacity: disabled || busy ? 0.5 : 1 }]}
    >
      {busy ? (
        <ActivityIndicator color={theme.onPrimary} />
      ) : (
        <Text style={[styles.primaryText, { color: theme.onPrimary }]}>{label}</Text>
      )}
    </PressableScale>
  );

  const title = mode === "create" ? "Novo modelo" : mode === "apply" ? "Aplicar modelo" : "Modelos de semana";

  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      <StandardScreenHeader
        title={title}
        subtitle={mode === "apply" ? activeTemplate?.name : undefined}
        onBack={mode === "list" ? undefined : () => setMode("list")}
        actions={
          mode === "list"
            ? [{ icon: "add", accessibilityLabel: "Novo modelo", onPress: () => setMode("create"), isPrimary: true }]
            : []
        }
      />
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={theme.primary} />
        </View>
      ) : (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingHorizontal: layout.horizontalPadding,
            paddingBottom: layout.stackBottomPadding,
            paddingTop: space.md,
            width: "100%",
            maxWidth: layout.contentMaxWidth,
            alignSelf: "center",
            gap: space.md,
          }}
        >
          {mode === "list" ? (
            <>
              <Text style={[styles.body, { color: theme.textSecondary }]}>
                Salve a semana de um aluno e aplique a vários de uma vez. Cada aluno recebe uma cópia própria, que você
                pode ajustar depois.
              </Text>
              {templates.length === 0 ? (
                <Enter index={0}>
                  <View style={[cardStyle, styles.empty]}>
                    <Ionicons name="copy-outline" size={30} color={theme.primary} />
                    <Text style={[styles.title, { color: theme.text }]}>Nenhum modelo salvo</Text>
                    <Text style={[styles.body, { color: theme.textSecondary, textAlign: "center" }]}>
                      Escolha um aluno com a semana pronta e salve como modelo.
                    </Text>
                    {primaryButton("Criar primeiro modelo", () => setMode("create"), false)}
                  </View>
                </Enter>
              ) : (
                templates.map((template, index) => (
                  <Enter key={template.id} index={index}>
                    <View style={cardStyle}>
                      <Text style={[styles.title, { color: theme.text }]}>{template.name}</Text>
                      <Text style={[styles.caption, { color: theme.textSecondary }]}>
                        {template.sessions.length} treino(s) de musculação · {template.aerobic.length} aeróbio(s) ·
                        validade {template.validityDays} dias
                        {template.sourceStudentName ? ` · base: ${template.sourceStudentName}` : ""}
                      </Text>
                      <View style={styles.actionsRow}>
                        <PressableScale
                          onPress={() => {
                            setActiveTemplate(template);
                            setSelected(new Set());
                            setSearch("");
                            setMode("apply");
                          }}
                          accessibilityRole="button"
                          style={[styles.secondary, { backgroundColor: theme.primarySoft, borderColor: theme.primaryBorder }]}
                        >
                          <Text style={[styles.secondaryText, { color: theme.primary }]}>Aplicar a alunos</Text>
                        </PressableScale>
                        <Pressable
                          onPress={() => confirmDelete(template)}
                          accessibilityRole="button"
                          accessibilityLabel={`Excluir ${template.name}`}
                          hitSlop={8}
                          style={styles.iconButton}
                        >
                          <Ionicons name="trash-outline" size={20} color={theme.textMuted} />
                        </Pressable>
                      </View>
                    </View>
                  </Enter>
                ))
              )}
            </>
          ) : null}

          {mode === "create" ? (
            <>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Nome do modelo (ex.: Hipertrofia 4x)"
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { color: theme.text, borderColor: theme.cardBorder, backgroundColor: theme.surface }]}
              />
              <View style={cardStyle}>
                <View style={styles.switchRow}>
                  <Text style={[styles.body, { color: theme.text }]}>Musculação</Text>
                  <Switch value={includeStrength} onValueChange={setIncludeStrength} />
                </View>
                <View style={styles.switchRow}>
                  <Text style={[styles.body, { color: theme.text }]}>Aeróbio</Text>
                  <Switch value={includeAerobic} onValueChange={setIncludeAerobic} />
                </View>
              </View>
              <Text style={[styles.title, { color: theme.text }]}>Copiar a semana de</Text>
              {searchField}
              <View style={cardStyle}>
                {filteredStudents.length === 0 ? (
                  <Text style={[styles.body, { color: theme.textSecondary }]}>Nenhum aluno encontrado.</Text>
                ) : (
                  filteredStudents.map((student) =>
                    renderStudentRow(student, sourceId === student.id, () => setSourceId(student.id)),
                  )
                )}
              </View>
              {primaryButton("Salvar modelo", handleCreate, !sourceId)}
            </>
          ) : null}

          {mode === "apply" && activeTemplate ? (
            <>
              {groups.length ? (
                <View style={{ gap: space.sm }}>
                  <Text style={[styles.caption, { color: theme.textSecondary }]}>Aplicar ao grupo</Text>
                  <View style={styles.chips}>
                    {groups.map((group) => (
                      <PressableScale
                        key={group.id}
                        onPress={() => selectGroup(group)}
                        accessibilityRole="button"
                        accessibilityLabel={`Selecionar grupo ${group.label}`}
                        style={[styles.chip, { borderColor: theme.primaryBorder, backgroundColor: theme.primarySoft }]}
                      >
                        <Text style={[styles.caption, { color: theme.primary, fontWeight: "700" }]}>
                          {group.label} ({students.filter((s) => studentMatchesGroup(s, group)).length})
                        </Text>
                      </PressableScale>
                    ))}
                  </View>
                </View>
              ) : null}
              <View style={styles.selectionBar}>
                <Text style={[styles.body, { color: theme.text }]}>{selected.size} selecionado(s)</Text>
                <View style={{ flexDirection: "row", gap: space.md }}>
                  <Pressable onPress={() => setSelected(new Set(filteredStudents.map((s) => s.id)))} hitSlop={8}>
                    <Text style={[styles.link, { color: theme.primary }]}>Todos</Text>
                  </Pressable>
                  <Pressable onPress={() => setSelected(new Set())} hitSlop={8}>
                    <Text style={[styles.link, { color: theme.textSecondary }]}>Limpar</Text>
                  </Pressable>
                </View>
              </View>
              {searchField}
              <View style={cardStyle}>
                {filteredStudents.length === 0 ? (
                  <Text style={[styles.body, { color: theme.textSecondary }]}>Nenhum aluno encontrado.</Text>
                ) : (
                  filteredStudents.map((student) =>
                    renderStudentRow(student, selected.has(student.id), () => toggleStudent(student.id)),
                  )
                )}
              </View>
              {primaryButton(
                selected.size ? `Aplicar a ${selected.size} aluno(s)` : "Selecione alunos",
                handleApply,
                selected.size === 0,
              )}
            </>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  card: { borderWidth: 1, borderRadius: radius.lg, padding: space.md, gap: space.sm },
  empty: { alignItems: "center", paddingVertical: space.xl },
  actionsRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: space.xs },
  secondary: { borderWidth: 1, borderRadius: radius.pill, paddingVertical: space.sm, paddingHorizontal: space.lg },
  secondaryText: { ...type.body, fontWeight: "700" },
  iconButton: { padding: space.sm },
  primary: {
    borderRadius: radius.pill,
    minHeight: 50,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: space.xl,
    alignSelf: "stretch",
  },
  primaryText: { ...type.body, fontWeight: "800" },
  input: { borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space.md, minHeight: 46, ...type.body },
  switchRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  studentRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingVertical: space.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  chip: { borderWidth: 1, borderRadius: radius.pill, paddingVertical: space.xs + 2, paddingHorizontal: space.md },
  selectionBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { ...type.title },
  name: { ...type.body, fontWeight: "700" },
  body: { ...type.body },
  caption: { ...type.caption },
  link: { ...type.body, fontWeight: "700" },
});
