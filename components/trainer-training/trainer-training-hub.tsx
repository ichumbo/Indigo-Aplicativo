import { Ionicons } from "@expo/vector-icons";
import { useMemo } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { HomeReveal } from "@/components/home-motion";
import { UserAvatar } from "@/components/user-avatar";
import type { StudentProfile } from "@/services/student-profile-store";

import { AppTheme, IconTile, SectionLabel, TrainerTrainingHeader } from "./shared";
import { TourTarget } from "@/components/onboarding/tour-target";
import { notifyOnboarding, useTourScroller } from "@/components/onboarding/onboarding-store";

type Props = {
  theme: AppTheme;
  brandColor: string;
  topInset: number;
  horizontalPadding: number;
  bottomPadding: number;
  students: StudentProfile[];
  loading: boolean;
  refreshing: boolean;
  search: string;
  onSearch: (value: string) => void;
  /** Quando true, o próximo aluno tocado abre direto o editor de novo treino. */
  pickingForNewWorkout: boolean;
  onTogglePickForNew: (value: boolean) => void;
  onRefresh: () => void;
  onBack?: () => void;
  onAddStudent: () => void;
  onOpenTemplates: () => void;
  onOpenMyExercises: () => void;
  onSelectStudent: (studentId: string) => void;
};

/** Visão do personal sem aluno escolhido: atalhos + busca + lista de alunos. */
export function TrainerTrainingHub({
  theme,
  brandColor,
  topInset,
  horizontalPadding,
  bottomPadding,
  students,
  loading,
  refreshing,
  search,
  onSearch,
  pickingForNewWorkout,
  onTogglePickForNew,
  onRefresh,
  onBack,
  onAddStudent,
  onOpenTemplates,
  onOpenMyExercises,
  onSelectStudent,
}: Props) {
  const tourScrollRef = useTourScroller("training");
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.registration?.fullName?.toLowerCase().includes(q) ||
        s.registration?.mainGoal?.toLowerCase().includes(q)
    );
  }, [students, search]);

  const shortcuts = [
    { key: "templates", icon: "albums-outline" as const, title: "Treinos padrões", hint: "Modelos prontos", onPress: onOpenTemplates },
    { key: "exercises", icon: "barbell-outline" as const, title: "Meus exercícios", hint: "Sua biblioteca", onPress: onOpenMyExercises },
  ];

  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      <StatusBar barStyle="light-content" />
      <TrainerTrainingHeader
        title="Treinos"
        subtitle={`${students.length} ${students.length === 1 ? "aluno" : "alunos"}`}
        topInset={topInset}
        horizontalPadding={horizontalPadding}
        brandColor={brandColor}
        theme={theme}
        onBack={undefined}
        onAdd={onAddStudent}
        addLabel="Cadastrar aluno"
      />

      <ScrollView
        ref={tourScrollRef as never}
        contentContainerStyle={{ paddingHorizontal: horizontalPadding, paddingBottom: bottomPadding, paddingTop: 4 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={brandColor} />}
      >
        <HomeReveal index={0}>
          <TourTarget id="training.new">
          <TouchableOpacity
            style={[styles.newWorkout, { backgroundColor: brandColor }]}
            onPress={() => {
              notifyOnboarding("training:new");
              onTogglePickForNew(!pickingForNewWorkout);
            }}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="Novo treino"
          >
            <View style={styles.newWorkoutIcon}>
              <Ionicons name={pickingForNewWorkout ? "close" : "add"} size={20} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.newWorkoutTitle}>{pickingForNewWorkout ? "Cancelar novo treino" : "Novo treino"}</Text>
              <Text style={styles.newWorkoutHint} numberOfLines={1}>
                {pickingForNewWorkout ? "Toque num aluno abaixo para montar" : "Escolha o aluno e monte a prescrição"}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.85)" />
          </TouchableOpacity>
          </TourTarget>
        </HomeReveal>

        <HomeReveal index={1}>
          <TourTarget id="training.shortcuts">
          <View style={styles.grid}>
            {shortcuts.map((item) => (
              <TouchableOpacity
                key={item.key}
                style={[styles.shortcut, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
                onPress={item.onPress}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel={item.title}
              >
                <IconTile name={item.icon} color={brandColor} />
                <View>
                  <Text style={[styles.shortcutTitle, { color: theme.text }]} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text style={styles.shortcutHint} numberOfLines={1}>
                    {item.hint}
                  </Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>
          </TourTarget>
        </HomeReveal>

        <HomeReveal index={2}>
          <SectionLabel right={search ? `${filtered.length} de ${students.length}` : undefined}>
            {pickingForNewWorkout ? "Para quem é o treino?" : "Alunos"}
          </SectionLabel>
          <View style={[styles.search, { backgroundColor: theme.card, borderColor: pickingForNewWorkout ? brandColor : theme.cardBorder }]}>
            <Ionicons name="search-outline" size={18} color={brandColor} />
            <TextInput
              style={[styles.searchInput, { color: theme.text }]}
              value={search}
              onChangeText={onSearch}
              placeholder="Buscar aluno ou objetivo"
              placeholderTextColor="#666"
              autoCapitalize="none"
              accessibilityLabel="Buscar aluno"
            />
            {search ? (
              <TouchableOpacity onPress={() => onSearch("")} hitSlop={8} accessibilityLabel="Limpar busca">
                <Ionicons name="close-circle" size={18} color="#888" />
              </TouchableOpacity>
            ) : null}
          </View>
        </HomeReveal>

        <HomeReveal index={3}>
          {loading ? (
            <View style={styles.state}>
              <ActivityIndicator color={brandColor} />
              <Text style={styles.stateText}>Carregando alunos...</Text>
            </View>
          ) : students.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
              <IconTile name="people-outline" color={brandColor} />
              <Text style={[styles.emptyTitle, { color: theme.text }]}>Nenhum aluno cadastrado</Text>
              <Text style={styles.stateText}>Cadastre seu primeiro aluno para começar a prescrever treinos.</Text>
              <TouchableOpacity
                style={[styles.pillButton, { backgroundColor: brandColor }]}
                onPress={onAddStudent}
                activeOpacity={0.75}
              >
                <Text style={styles.pillButtonText}>Cadastrar aluno</Text>
              </TouchableOpacity>
            </View>
          ) : filtered.length === 0 ? (
            <View style={styles.state}>
              <Text style={styles.stateText}>Nenhum aluno encontrado para “{search}”.</Text>
              <TouchableOpacity
                onPress={() => onSearch("")}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Limpar busca"
                style={{ marginTop: 10, minHeight: 44, justifyContent: "center", paddingHorizontal: 16 }}
              >
                <Text style={{ color: brandColor, fontWeight: "700" }}>Limpar busca</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={[styles.list, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
              {filtered.map((s, index) => (
                <TouchableOpacity
                  key={s.id}
                  testID="trainer-student-row"
                  style={[styles.row, index > 0 && { borderTopWidth: 1, borderTopColor: theme.cardBorder }]}
                  onPress={() => onSelectStudent(s.id)}
                  activeOpacity={0.75}
                  accessibilityRole="button"
                  accessibilityLabel={`Abrir treinos de ${s.registration?.fullName || "aluno"}`}
                >
                  <UserAvatar uri={s.registration?.avatar} name={s.registration?.fullName} size={42} />
                  <View style={styles.rowCopy}>
                    <Text style={[styles.rowName, { color: theme.text }]} numberOfLines={1}>
                      {s.registration?.fullName || "Aluno"}
                    </Text>
                    <Text style={styles.rowSub} numberOfLines={1}>
                      {s.registration?.mainGoal || "Objetivo não informado"}
                    </Text>
                  </View>
                  {pickingForNewWorkout ? (
                    <View style={[styles.rowTag, { backgroundColor: `${brandColor}1F` }]}>
                      <Text style={[styles.rowTagText, { color: brandColor }]}>Montar</Text>
                    </View>
                  ) : (
                    <Ionicons name="chevron-forward" size={16} color="#71717A" />
                  )}
                </TouchableOpacity>
              ))}
            </View>
          )}
        </HomeReveal>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  newWorkout: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 20,
    padding: 16,
  },
  newWorkoutIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  newWorkoutTitle: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
  newWorkoutHint: { color: "rgba(255,255,255,0.8)", fontSize: 12, fontWeight: "600", marginTop: 2 },
  grid: { flexDirection: "row", justifyContent: "space-between", marginTop: 12 },
  shortcut: {
    width: "48.5%",
    height: 104,
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    justifyContent: "space-between",
  },
  shortcutTitle: { fontSize: 14, fontWeight: "800" },
  shortcutHint: { color: "#8A8A8A", fontSize: 12, fontWeight: "600", marginTop: 2 },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 16,
    height: 46,
    marginBottom: 12,
  },
  searchInput: { flex: 1, fontSize: 14, fontWeight: "600", paddingVertical: 0 },
  list: { borderRadius: 20, borderWidth: 1, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  rowCopy: { flex: 1, minWidth: 0 },
  rowName: { fontSize: 15, fontWeight: "700" },
  rowSub: { color: "#8A8A8A", fontSize: 12, fontWeight: "600", marginTop: 2 },
  rowTag: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  rowTagText: { fontSize: 12, fontWeight: "800" },
  state: { alignItems: "center", paddingVertical: 28, gap: 8 },
  stateText: { color: "#8A8A8A", fontSize: 13, fontWeight: "600", textAlign: "center" },
  emptyCard: { alignItems: "center", gap: 10, borderRadius: 20, borderWidth: 1, padding: 22 },
  emptyTitle: { fontSize: 16, fontWeight: "800" },
  pillButton: { borderRadius: 999, paddingHorizontal: 18, paddingVertical: 11, marginTop: 4 },
  pillButtonText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
});
