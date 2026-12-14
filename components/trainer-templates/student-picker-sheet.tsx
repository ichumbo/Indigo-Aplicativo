import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import { ActivityIndicator, Modal, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { UserAvatar } from "@/components/user-avatar";
import type { TrainerHomeStudentSummary } from "@/services/trainer-home-store";
import { normalizeText } from "./template-data";

type BaseProps = {
  visible: boolean;
  title: string;
  subtitle?: string;
  students: TrainerHomeStudentSummary[];
  color: string;
  busy?: boolean;
  onClose: () => void;
};

type ApplyProps = BaseProps & {
  selectionMode: "multiple";
  /** IDs que já receberam o modelo (só para marcar na lista). */
  alreadyApplied?: string[];
  onConfirm: (studentIds: string[], publishNow: boolean) => void;
};

type PickProps = BaseProps & {
  selectionMode: "single";
  onConfirm: (studentId: string) => void;
};

/** Lista de alunos com busca. "multiple" = aplicar modelo; "single" = escolher um aluno. */
export function StudentPickerSheet(props: ApplyProps | PickProps) {
  const { visible, title, subtitle, students, color, busy, onClose } = props;
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [publishNow, setPublishNow] = useState(false);

  const reset = () => {
    setQuery("");
    setSelected([]);
  };
  const close = () => {
    reset();
    onClose();
  };

  const filtered = useMemo(() => {
    const q = normalizeText(query);
    return q ? students.filter((s) => s.searchText.includes(q) || normalizeText(s.name).includes(q)) : students;
  }, [query, students]);

  const applied = props.selectionMode === "multiple" ? new Set(props.alreadyApplied ?? []) : new Set<string>();
  const allSelected = filtered.length > 0 && filtered.every((s) => selected.includes(s.id));

  const toggle = (id: string) => {
    if (props.selectionMode === "single") {
      reset();
      props.onConfirm(id);
      return;
    }
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={close}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 14) }]}>
          <View style={styles.header}>
            <View style={styles.headerCopy}>
              <Text style={styles.title} numberOfLines={1}>
                {title}
              </Text>
              {subtitle ? (
                <Text style={styles.subtitle} numberOfLines={2}>
                  {subtitle}
                </Text>
              ) : null}
            </View>
            <TouchableOpacity activeOpacity={0.75} onPress={close} style={styles.close} accessibilityLabel="Fechar">
              <Ionicons name="close" size={20} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <View style={styles.search}>
            <Ionicons name="search-outline" size={17} color={color} />
            <TextInput
              style={styles.searchInput}
              value={query}
              onChangeText={setQuery}
              placeholder="Buscar aluno"
              placeholderTextColor="#666"
              autoCapitalize="none"
            />
          </View>

          {props.selectionMode === "multiple" && filtered.length > 1 ? (
            <TouchableOpacity
              activeOpacity={0.75}
              style={styles.selectAll}
              onPress={() =>
                setSelected(allSelected ? selected.filter((id) => !filtered.some((s) => s.id === id)) : Array.from(new Set([...selected, ...filtered.map((s) => s.id)])))
              }
            >
              <Text style={[styles.selectAllText, { color }]}>{allSelected ? "Limpar seleção" : "Selecionar todos"}</Text>
            </TouchableOpacity>
          ) : null}

          <ScrollView style={styles.list} contentContainerStyle={styles.listContent} keyboardShouldPersistTaps="handled">
            {filtered.length === 0 ? <Text style={styles.empty}>Nenhum aluno encontrado.</Text> : null}
            {filtered.map((student) => {
              const isSelected = selected.includes(student.id);
              return (
                <TouchableOpacity
                  key={student.id}
                  activeOpacity={0.75}
                  onPress={() => toggle(student.id)}
                  style={[styles.row, isSelected && { borderColor: color, backgroundColor: `${color}14` }]}
                  accessibilityRole={props.selectionMode === "multiple" ? "checkbox" : "button"}
                  accessibilityState={props.selectionMode === "multiple" ? { checked: isSelected } : undefined}
                >
                  <UserAvatar uri={student.avatar} name={student.name} size={38} />
                  <View style={styles.rowCopy}>
                    <Text style={styles.rowName} numberOfLines={1}>
                      {student.name}
                    </Text>
                    <Text style={styles.rowMeta} numberOfLines={1}>
                      {applied.has(student.id) ? "Já recebeu este modelo · " : ""}
                      {student.currentWorkoutName || student.objective || student.statusLabel}
                    </Text>
                  </View>
                  {props.selectionMode === "multiple" ? (
                    <View style={[styles.check, isSelected && { backgroundColor: color, borderColor: color }]}>
                      {isSelected ? <Ionicons name="checkmark" size={14} color="#FFFFFF" /> : null}
                    </View>
                  ) : (
                    <Ionicons name="chevron-forward" size={16} color="#71717A" />
                  )}
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {props.selectionMode === "multiple" ? (
            <View style={styles.footer}>
              <View style={styles.publishRow}>
                <View style={styles.publishCopy}>
                  <Text style={styles.publishTitle}>Liberar agora</Text>
                  <Text style={styles.publishHint} numberOfLines={2}>
                    {publishNow ? "O aluno já vê o treino." : "Entra como rascunho para você revisar."}
                  </Text>
                </View>
                <Switch value={publishNow} onValueChange={setPublishNow} trackColor={{ true: color, false: "#333" }} thumbColor="#FFFFFF" />
              </View>
              <TouchableOpacity
                activeOpacity={0.75}
                disabled={!selected.length || busy}
                onPress={() => {
                  const ids = selected;
                  reset();
                  props.onConfirm(ids, publishNow);
                }}
                style={[styles.confirm, { backgroundColor: color, opacity: !selected.length || busy ? 0.45 : 1 }]}
              >
                {busy ? <ActivityIndicator color="#FFFFFF" /> : <Ionicons name="paper-plane-outline" size={17} color="#FFFFFF" />}
                <Text style={styles.confirmText} numberOfLines={1}>
                  {selected.length ? `Aplicar a ${selected.length} ${selected.length === 1 ? "aluno" : "alunos"}` : "Selecione alunos"}
                </Text>
              </TouchableOpacity>
            </View>
          ) : busy ? (
            <ActivityIndicator color={color} style={{ marginVertical: 12 }} />
          ) : null}
        </View>
      </View>
    </Modal>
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
    maxHeight: "88%",
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
  },
  header: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingHorizontal: 18, paddingTop: 18 },
  headerCopy: { flex: 1, minWidth: 0 },
  title: { color: "#FFFFFF", fontSize: 19, fontWeight: "800" },
  subtitle: { color: "#A1A1AA", fontSize: 13, marginTop: 3, lineHeight: 18 },
  close: { width: 36, height: 36, borderRadius: 999, backgroundColor: "#1E1E1E", alignItems: "center", justifyContent: "center" },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 18,
    marginTop: 14,
    backgroundColor: "#0E0E0E",
    borderWidth: 1,
    borderColor: "#262626",
    borderRadius: 14,
    paddingHorizontal: 12,
    minHeight: 46,
  },
  searchInput: { flex: 1, color: "#FFFFFF", fontSize: 14, paddingVertical: 8 },
  selectAll: { alignSelf: "flex-end", marginRight: 18, marginTop: 10, paddingVertical: 4 },
  selectAllText: { fontSize: 13, fontWeight: "800" },
  list: { flexGrow: 0 },
  listContent: { paddingHorizontal: 18, paddingVertical: 12, gap: 8 },
  empty: { color: "#71717A", fontSize: 13, textAlign: "center", paddingVertical: 20 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#1F1F1F",
    backgroundColor: "#0E0E0E",
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  rowCopy: { flex: 1, minWidth: 0 },
  rowName: { color: "#FFFFFF", fontSize: 14.5, fontWeight: "800" },
  rowMeta: { color: "#A1A1AA", fontSize: 12, marginTop: 2 },
  check: { width: 24, height: 24, borderRadius: 999, borderWidth: 1.5, borderColor: "#3F3F46", alignItems: "center", justifyContent: "center" },
  footer: { paddingHorizontal: 18, paddingTop: 10, gap: 12, borderTopWidth: 1, borderTopColor: "#1F1F1F" },
  publishRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  publishCopy: { flex: 1, minWidth: 0 },
  publishTitle: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  publishHint: { color: "#A1A1AA", fontSize: 12, marginTop: 2 },
  confirm: { height: 50, borderRadius: 999, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 14 },
  confirmText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800", flexShrink: 1 },
});
