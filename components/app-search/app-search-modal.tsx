import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { type ComponentRef, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { UserAvatar } from "@/components/user-avatar";
import { useAppTheme } from "@/hooks/use-app-theme";

import { AppSearchItem, TRAINER_SEARCH_CATALOG, normalizeSearch } from "./trainer-search-catalog";

export type AppSearchStudent = { id: string; name: string; avatar?: string; objective?: string };

type Props = {
  visible: boolean;
  onClose: () => void;
  brandColor: string;
  students?: AppSearchStudent[];
};

const INDEXED = TRAINER_SEARCH_CATALOG.map((item) => ({
  item,
  haystack: normalizeSearch([item.title, item.detail, ...item.keywords].join(" ")),
  title: normalizeSearch(item.title),
}));

/** Busca de funções/telas do personal + alunos por nome. Toque navega. */
export function AppSearchModal({ visible, onClose, brandColor, students = [] }: Props) {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [query, setQuery] = useState("");
  const deferred = useDeferredValue(query);
  const q = normalizeSearch(deferred);

  useEffect(() => {
    if (!visible) return;
    setQuery("");
    const t = setTimeout(() => inputRef.current?.focus(), 250);
    return () => clearTimeout(t);
  }, [visible]);

  const functions = useMemo(() => {
    if (!q) return TRAINER_SEARCH_CATALOG;
    const terms = q.split(/\s+/);
    return INDEXED.filter((entry) => terms.every((term) => entry.haystack.includes(term)))
      .sort((a, b) => Number(b.title.startsWith(q)) - Number(a.title.startsWith(q)))
      .map((entry) => entry.item);
  }, [q]);

  const matchedStudents = useMemo(() => {
    if (!q) return [];
    return students.filter((s) => normalizeSearch(s.name).includes(q)).slice(0, 6);
  }, [q, students]);

  const go = (item: AppSearchItem) => {
    onClose();
    router.push((item.params ? { pathname: item.route, params: item.params } : item.route) as never);
  };

  const openStudent = (student: AppSearchStudent) => {
    onClose();
    router.push({ pathname: "/profile" as never, params: { studentId: student.id } });
  };

  const empty = !functions.length && !matchedStudents.length;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} presentationStyle="fullScreen">
      <KeyboardAvoidingView
        style={[styles.root, { backgroundColor: theme.background, paddingTop: insets.top + 12 }]}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.bar}>
          <View style={[styles.field, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
            <Ionicons name="search" size={18} color={brandColor} />
            <TextInput
              ref={inputRef}
              value={query}
              onChangeText={setQuery}
              placeholder="Buscar funções ou alunos…"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, { color: theme.text }]}
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="search"
              accessibilityLabel="Buscar funções ou alunos"
              onSubmitEditing={() => {
                if (functions[0]) go(functions[0]);
                else if (matchedStudents[0]) openStudent(matchedStudents[0]);
              }}
            />
            {query ? (
              <TouchableOpacity onPress={() => setQuery("")} activeOpacity={0.75} accessibilityLabel="Limpar busca" hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={theme.textMuted} />
              </TouchableOpacity>
            ) : null}
          </View>
          <TouchableOpacity onPress={onClose} activeOpacity={0.75} accessibilityRole="button" style={styles.cancel}>
            <Text style={[styles.cancelText, { color: brandColor }]}>Fechar</Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
          showsVerticalScrollIndicator={false}
        >
          {matchedStudents.length ? (
            <>
              <Text style={[styles.groupLabel, { color: theme.textSecondary }]}>Alunos</Text>
              <View style={[styles.box, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
                {matchedStudents.map((student, index) => (
                  <TouchableOpacity
                    key={student.id}
                    style={[styles.row, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.cardBorder }]}
                    onPress={() => openStudent(student)}
                    activeOpacity={0.75}
                    accessibilityRole="button"
                    accessibilityLabel={`Abrir aluno ${student.name}`}
                  >
                    <UserAvatar uri={student.avatar} size={34} />
                    <View style={styles.text}>
                      <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>{student.name}</Text>
                      {student.objective ? (
                        <Text style={[styles.detail, { color: theme.textSecondary }]} numberOfLines={1}>{student.objective}</Text>
                      ) : null}
                    </View>
                    <Ionicons name="chevron-forward" size={15} color={theme.textMuted} />
                  </TouchableOpacity>
                ))}
              </View>
            </>
          ) : null}

          {functions.length ? (
            <>
              <Text style={[styles.groupLabel, { color: theme.textSecondary }]}>{q ? "Funções" : "Todas as funções"}</Text>
              <View style={[styles.box, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
                {functions.map((item, index) => (
                  <TouchableOpacity
                    key={item.id}
                    style={[styles.row, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.cardBorder }]}
                    onPress={() => go(item)}
                    activeOpacity={0.75}
                    accessibilityRole="button"
                    accessibilityLabel={`${item.title}: ${item.detail}`}
                  >
                    <View style={[styles.iconSquare, { backgroundColor: `${brandColor}1F` }]}>
                      <Ionicons name={item.icon} size={18} color={brandColor} />
                    </View>
                    <View style={styles.text}>
                      <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>{item.title}</Text>
                      <Text style={[styles.detail, { color: theme.textSecondary }]} numberOfLines={1}>{item.detail}</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={15} color={theme.textMuted} />
                  </TouchableOpacity>
                ))}
              </View>
            </>
          ) : null}

          {empty ? (
            <View style={styles.empty}>
              <Ionicons name="search-outline" size={26} color={brandColor} />
              <Text style={[styles.emptyTitle, { color: theme.text }]}>Nada encontrado</Text>
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                Tente outra palavra, como “treino”, “cor” ou o nome do aluno.
              </Text>
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 16 },
  bar: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 6 },
  field: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 46,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
  },
  input: { flex: 1, minWidth: 0, fontSize: 15, fontWeight: "600", paddingVertical: 0 },
  cancel: { paddingVertical: 8, paddingLeft: 4 },
  cancelText: { fontSize: 14.5, fontWeight: "700" },
  groupLabel: { fontSize: 12, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.6, marginTop: 18, marginBottom: 8, marginLeft: 4 },
  box: { borderRadius: 20, borderWidth: 1, paddingHorizontal: 14 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
  iconSquare: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  text: { flex: 1, minWidth: 0 },
  title: { fontSize: 15, fontWeight: "700" },
  detail: { fontSize: 12.5, fontWeight: "500", marginTop: 2 },
  empty: { alignItems: "center", gap: 6, paddingTop: 48, paddingHorizontal: 24 },
  emptyTitle: { fontSize: 15, fontWeight: "800" },
  emptyText: { fontSize: 13, textAlign: "center", lineHeight: 18 },
});
