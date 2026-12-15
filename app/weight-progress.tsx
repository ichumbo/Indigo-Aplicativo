import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Modal,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { useResponsiveLayout } from "@/constants/responsive";
import { useAppTheme } from "@/hooks/use-app-theme";
import { StandardScreenHeader } from "@/components/StandardScreenHeader";
import { HomeReveal } from "@/components/home-motion";
import { WeightChartCard } from "@/components/weight/WeightChartCard";
import { WeightGoalGrid } from "@/components/weight/WeightGoalGrid";
import { WeightHero } from "@/components/weight/WeightHero";
import { WeightTimeline } from "@/components/weight/WeightTimeline";
import { fmtKg } from "@/components/weight/types";
import { useTrainerBranding } from "@/hooks/use-trainer-branding";
import { createThemedStyleSheet, getActiveBrandColor } from "@/services/theme-store";

const STORAGE_KEY = "@dragoncorp/weight_progress_store/v2";

type WeightRecord = {
  id: string;
  date: string; // "DD/MM" or "YYYY-MM-DD"
  fullDate: string; // "29 Dez 2024"
  weight: number;
  note?: string;
};

type WeightGoalConfig = {
  startWeight: number;
  goalWeight: number;
  startDate: string;
};

const DEFAULT_GOAL: WeightGoalConfig = {
  startWeight: 78.0,
  goalWeight: 72.0,
  startDate: "15 Jan 2024",
};

const DEFAULT_RECORDS: WeightRecord[] = [
  { id: "1", date: "01/12", fullDate: "01 Dez 2024", weight: 75.2, note: "Pós-treino em jejum" },
  { id: "2", date: "08/12", fullDate: "08 Dez 2024", weight: 74.8, note: "Manhã" },
  { id: "3", date: "15/12", fullDate: "15 Dez 2024", weight: 74.5, note: "Após cardio" },
  { id: "4", date: "22/12", fullDate: "22 Dez 2024", weight: 74.1, note: "Em jejum" },
  { id: "5", date: "29/12", fullDate: "29 Dez 2024", weight: 73.8, note: "Avaliação semanal" },
];

const PERIOD_OPTIONS = ["Semanal", "Mensal", "Anual"];

export default function WeightProgressScreen() {
  const router = useRouter();
  const layout = useResponsiveLayout();
  const { theme, isDark } = useAppTheme();
  const { primaryColor } = useTrainerBranding();
  const accent = primaryColor || theme.primary;

  const [records, setRecords] = useState<WeightRecord[]>(DEFAULT_RECORDS);
  const [goalConfig, setGoalConfig] = useState<WeightGoalConfig>(DEFAULT_GOAL);
  const [selectedPeriod, setSelectedPeriod] = useState("Mensal");
  const [selectedPointIndex, setSelectedPointIndex] = useState<number | null>(records.length - 1);

  // Modal States
  const [addModalVisible, setAddModalVisible] = useState(false);
  const [configModalVisible, setConfigModalVisible] = useState(false);

  // Form States for New Weight
  const [newWeight, setNewWeight] = useState("");
  const [newNote, setNewNote] = useState("");

  // Form States for Goal Config
  const [configForm, setConfigForm] = useState({
    startWeight: "78.0",
    goalWeight: "72.0",
    startDate: "15 Jan 2024",
  });

  // Load from Storage
  useEffect(() => {
    (async () => {
      try {
        const stored = await AsyncStorage.getItem(STORAGE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (parsed.records) setRecords(parsed.records);
          if (parsed.goalConfig) setGoalConfig(parsed.goalConfig);
        }
      } catch {
        // Fallback to default state
      }
    })();
  }, []);

  const saveState = async (newRecords: WeightRecord[], newGoal: WeightGoalConfig) => {
    try {
      await AsyncStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ records: newRecords, goalConfig: newGoal })
      );
    } catch {
      // Ignore
    }
  };

  // Calculations
  const currentWeight = records.length > 0 ? records[records.length - 1].weight : goalConfig.startWeight;
  const initialWeight = goalConfig.startWeight;
  const targetWeight = goalConfig.goalWeight;

  const totalToLose = Math.max(0.1, initialWeight - targetWeight);
  const totalLost = Math.max(0, initialWeight - currentWeight);
  const remainingWeight = Math.max(0, currentWeight - targetWeight);
  const progressPercentage = Math.min(100, Math.max(0, Math.round((totalLost / totalToLose) * 100)));

  // Handle Adding New Weigh-in
  const handleAddWeight = () => {
    const val = parseFloat(newWeight.replace(",", "."));
    if (isNaN(val) || val <= 30 || val >= 300) {
      Alert.alert("Valor inválido", "Informe um peso válido (ex: 74.2).");
      return;
    }

    const now = new Date();
    const day = String(now.getDate()).padStart(2, "0");
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const monthsNames = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

    const newRec: WeightRecord = {
      id: `weight-${Date.now()}`,
      date: `${day}/${month}`,
      fullDate: `${day} ${monthsNames[now.getMonth()]} ${now.getFullYear()}`,
      weight: parseFloat(val.toFixed(1)),
      note: newNote.trim() || undefined,
    };

    const nextRecords = [...records, newRec];
    setRecords(nextRecords);
    setSelectedPointIndex(nextRecords.length - 1);
    setNewWeight("");
    setNewNote("");
    setAddModalVisible(false);
    void saveState(nextRecords, goalConfig);
  };

  // Handle Editing Goal Config
  const handleSaveGoalConfig = () => {
    const start = parseFloat(configForm.startWeight.replace(",", "."));
    const goal = parseFloat(configForm.goalWeight.replace(",", "."));

    if (isNaN(start) || isNaN(goal)) {
      Alert.alert("Erro", "Preencha os valores corretamente.");
      return;
    }

    const nextGoal: WeightGoalConfig = {
      startWeight: start,
      goalWeight: goal,
      startDate: configForm.startDate.trim() || goalConfig.startDate,
    };

    setGoalConfig(nextGoal);
    setConfigModalVisible(false);
    void saveState(records, nextGoal);
  };

  const handleDeleteRecord = (id: string) => {
    Alert.alert("Excluir Registro", "Deseja remover este registro de peso?", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Excluir",
        style: "destructive",
        onPress: () => {
          const next = records.filter((r) => r.id !== id);
          setRecords(next);
          setSelectedPointIndex(next.length ? next.length - 1 : null);
          void saveState(next, goalConfig);
        },
      },
    ]);
  };

  const chartData = useMemo(() => {
    if (!records.length) return [];
    if (selectedPeriod === "Semanal") return records.slice(-4);
    if (selectedPeriod === "Mensal") return records.slice(-6);
    return records;
  }, [records, selectedPeriod]);

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />

      {/* CABEÇALHO PADRONIZADO */}
      <StandardScreenHeader
        title="Progresso de Peso"
        subtitle="Acompanhamento de evolução"
        onBack={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)"))}
        actions={[
          {
            icon: "options-outline",
            onPress: () => {
              setConfigForm({
                startWeight: String(goalConfig.startWeight),
                goalWeight: String(goalConfig.goalWeight),
                startDate: goalConfig.startDate,
              });
              setConfigModalVisible(true);
            },
            accessibilityLabel: "Configurar Meta",
          },
        ]}
      />

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingHorizontal: layout.horizontalPadding,
            paddingBottom: layout.tabBarContentPadding + 40,
            maxWidth: layout.contentMaxWidth,
          },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="always"
      >
        <HomeReveal index={0}>
          <WeightHero
            accent={accent}
            current={currentWeight}
            start={initialWeight}
            goal={targetWeight}
            progress={progressPercentage}
            remaining={remainingWeight}
            lastDate={records.length ? records[records.length - 1].fullDate : undefined}
            onRegister={() => setAddModalVisible(true)}
          />
        </HomeReveal>

        <HomeReveal index={1}>
          <WeightChartCard
            accent={accent}
            data={chartData}
            periods={PERIOD_OPTIONS}
            period={selectedPeriod}
            onPeriod={(p) => {
              setSelectedPeriod(p);
              setSelectedPointIndex(null);
            }}
            selectedIndex={selectedPointIndex}
            onSelect={(idx) => setSelectedPointIndex(idx)}
            goal={targetWeight}
          />
        </HomeReveal>

        <HomeReveal index={2}>
          <WeightGoalGrid
            cells={[
              { label: "PESO INICIAL", value: `${fmtKg(goalConfig.startWeight)} kg`, icon: "scale-outline", color: theme.textSecondary },
              { label: "PESO OBJETIVO", value: `${fmtKg(goalConfig.goalWeight)} kg`, icon: "flag-outline", color: accent },
              { label: "INÍCIO DO PLANO", value: goalConfig.startDate, icon: "calendar-outline", color: theme.textSecondary },
              { label: "TOTAL ELIMINADO", value: `−${fmtKg(totalLost)} kg`, icon: "trending-down", color: "#34C759" },
            ]}
          />
        </HomeReveal>

        <HomeReveal index={3}>
          <WeightTimeline
            accent={accent}
            records={records}
            onAdd={() => setAddModalVisible(true)}
            onDelete={handleDeleteRecord}
          />
        </HomeReveal>
      </ScrollView>

      {/* MODAL: REGISTRAR PESO */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={addModalVisible}
        onRequestClose={() => setAddModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
            <View style={styles.modalTopHeader}>
              <View style={styles.modalTitleIconBox}>
                <Ionicons name="scale" size={18} color={getActiveBrandColor()} />
                <Text style={[styles.modalHeaderTitle, { color: theme.text }]}>Nova Pesagem</Text>
              </View>
              <TouchableOpacity onPress={() => setAddModalVisible(false)} style={[styles.modalCloseBtn, { backgroundColor: theme.cardSecondary }]}>
                <Ionicons name="close" size={20} color={theme.text} />
              </TouchableOpacity>
            </View>

            <Text style={[styles.modalDescription, { color: theme.textSecondary }]}>
              Insira o peso aferido na balança para atualizar seu gráfico e meta.
            </Text>

            <View style={styles.inputGroup}>
              <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>Peso Atual (kg)</Text>
              <TextInput
                style={[styles.fieldInputBig, { backgroundColor: theme.inputBackground, borderColor: theme.inputBorder, color: theme.text }]}
                value={newWeight}
                onChangeText={setNewWeight}
                placeholder="Ex: 73.5"
                placeholderTextColor={theme.placeholder}
                keyboardType="numeric"
                autoFocus
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>Observação / Momento (Opcional)</Text>
              <TextInput
                style={[styles.fieldInput, { backgroundColor: theme.inputBackground, borderColor: theme.inputBorder, color: theme.text }]}
                value={newNote}
                onChangeText={setNewNote}
                placeholder="Ex: Em jejum pós-treino"
                placeholderTextColor={theme.placeholder}
                maxLength={40}
              />
            </View>

            <View style={styles.modalActionsRow}>
              <TouchableOpacity
                style={[styles.modalCancelBtn, { backgroundColor: theme.cardSecondary, borderColor: theme.cardBorder, borderWidth: 1 }]}
                onPress={() => setAddModalVisible(false)}
              >
                <Text style={[styles.modalCancelBtnText, { color: theme.textSecondary }]}>Cancelar</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.modalSubmitBtn}
                onPress={handleAddWeight}
                activeOpacity={0.8}
              >
                <Text style={styles.modalSubmitBtnText}>Salvar Registro</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL: CONFIGURAR META */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={configModalVisible}
        onRequestClose={() => setConfigModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
            <View style={styles.modalTopHeader}>
              <View style={styles.modalTitleIconBox}>
                <Ionicons name="options" size={18} color={getActiveBrandColor()} />
                <Text style={[styles.modalHeaderTitle, { color: theme.text }]}>Ajustar Meta</Text>
              </View>
              <TouchableOpacity onPress={() => setConfigModalVisible(false)} style={[styles.modalCloseBtn, { backgroundColor: theme.cardSecondary }]}>
                <Ionicons name="close" size={20} color={theme.text} />
              </TouchableOpacity>
            </View>

            <Text style={[styles.modalDescription, { color: theme.textSecondary }]}>
              Defina os parâmetros iniciais e o peso alvo do seu plano.
            </Text>

            <View style={styles.inputGroup}>
              <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>Peso Inicial (kg)</Text>
              <TextInput
                style={[styles.fieldInput, { backgroundColor: theme.inputBackground, borderColor: theme.inputBorder, color: theme.text }]}
                value={configForm.startWeight}
                onChangeText={(text) => setConfigForm((prev) => ({ ...prev, startWeight: text }))}
                placeholder="78.0"
                placeholderTextColor={theme.placeholder}
                keyboardType="numeric"
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>Peso Objetivo / Meta (kg)</Text>
              <TextInput
                style={[styles.fieldInput, { backgroundColor: theme.inputBackground, borderColor: theme.inputBorder, color: theme.text }]}
                value={configForm.goalWeight}
                onChangeText={(text) => setConfigForm((prev) => ({ ...prev, goalWeight: text }))}
                placeholder="72.0"
                placeholderTextColor={theme.placeholder}
                keyboardType="numeric"
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>Data de Início</Text>
              <TextInput
                style={[styles.fieldInput, { backgroundColor: theme.inputBackground, borderColor: theme.inputBorder, color: theme.text }]}
                value={configForm.startDate}
                onChangeText={(text) => setConfigForm((prev) => ({ ...prev, startDate: text }))}
                placeholder="15 Jan 2024"
                placeholderTextColor={theme.placeholder}
              />
            </View>

            <View style={styles.modalActionsRow}>
              <TouchableOpacity
                style={[styles.modalCancelBtn, { backgroundColor: theme.cardSecondary, borderColor: theme.cardBorder, borderWidth: 1 }]}
                onPress={() => setConfigModalVisible(false)}
              >
                <Text style={[styles.modalCancelBtnText, { color: theme.textSecondary }]}>Cancelar</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.modalSubmitBtn}
                onPress={handleSaveGoalConfig}
                activeOpacity={0.8}
              >
                <Text style={styles.modalSubmitBtnText}>Salvar Meta</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}


const styles = createThemedStyleSheet({
  container: {
    flex: 1,
    backgroundColor: "#0d0d0d",
  },
  header: {
    width: "100%",
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 14,
  },
  headerBackButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#161616",
    borderWidth: 1,
    borderColor: "#262626",
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitleBlock: {
    alignItems: "center",
  },
  headerTitle: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "900",
    letterSpacing: -0.3,
  },
  headerSubtitle: {
    color: "#777",
    fontSize: 11,
    fontWeight: "600",
    marginTop: 2,
  },
  headerConfigButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#161616",
    borderWidth: 1,
    borderColor: "#262626",
    alignItems: "center",
    justifyContent: "center",
  },
  scrollContent: {
    width: "100%",
    alignSelf: "center",
  },
  kpiRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 14,
  },
  kpiCard: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 90,
  },
  kpiLabel: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  kpiValueRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "center",
    marginVertical: 2,
  },
  kpiValueNumber: {
    fontSize: 19,
    fontWeight: "900",
    letterSpacing: -0.5,
  },
  kpiValueUnit: {
    fontSize: 11,
    fontWeight: "700",
    marginLeft: 2,
  },
  kpiValueGreen: {
    color: "#10b981",
  },
  kpiBadgeNeutral: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  kpiBadgeNeutralText: {
    fontSize: 9,
    fontWeight: "700",
  },
  kpiBadgeRed: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: "rgba(217, 0, 0, 0.12)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  kpiBadgeRedText: {
    color: "#D90000",
    fontSize: 9,
    fontWeight: "800",
  },
  kpiBadgeGreen: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: "rgba(16, 185, 129, 0.12)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  kpiBadgeGreenText: {
    color: "#10b981",
    fontSize: 9,
    fontWeight: "900",
  },
  progressCardClean: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    marginBottom: 18,
  },
  progressCardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  progressTitleGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  targetIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: "rgba(217, 0, 0, 0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  progressMainTitle: {
    fontSize: 15,
    fontWeight: "900",
  },
  progressSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  whiteHighlight: {
    fontWeight: "800",
  },
  percentageBadge: {
    backgroundColor: "#D90000",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  percentageBadgeText: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "900",
  },
  progressBarTrack: {
    height: 6,
    borderRadius: 3,
    overflow: "hidden",
    marginBottom: 12,
  },
  progressBarFill: {
    height: "100%",
    backgroundColor: "#D90000",
    borderRadius: 3,
  },
  milestonesRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  milestoneItem: {
    flexDirection: "column",
  },
  milestoneDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginBottom: 3,
  },
  milestoneDotActive: {
    backgroundColor: "#D90000",
  },
  milestoneDotGoal: {
  },
  milestoneLabel: {
    fontSize: 10,
    fontWeight: "600",
  },
  milestoneLabelActive: {
    color: "#D90000",
    fontWeight: "800",
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
    marginTop: 6,
  },
  sectionHeading: {
    fontSize: 16,
    fontWeight: "900",
    letterSpacing: -0.3,
  },
  periodPillContainer: {
    flexDirection: "row",
    borderRadius: 10,
    padding: 2,
    borderWidth: 1,
  },
  periodPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  periodPillActive: {
    backgroundColor: "#D90000",
  },
  periodPillText: {
    fontSize: 11,
    fontWeight: "700",
  },
  periodPillTextActive: {
    color: "#fff",
  },
  chartWrapperCard: {
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 12,
    marginBottom: 20,
  },
  chartSelectedInfo: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 8,
    marginBottom: 10,
    borderBottomWidth: 1,
    paddingBottom: 10,
  },
  chartSelectedLeft: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 8,
  },
  chartSelectedWeight: {
    fontSize: 18,
    fontWeight: "900",
  },
  chartSelectedDate: {
    fontSize: 12,
    fontWeight: "600",
  },
  chartSelectedNoteBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(217, 0, 0, 0.1)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    maxWidth: 160,
  },
  chartSelectedNoteText: {
    color: "#D90000",
    fontSize: 10,
    fontWeight: "800",
  },
  chartEmptyBox: {
    height: 140,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  chartEmptyText: {
    fontSize: 12,
  },
  historySectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  addSmallButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#D90000",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  addSmallButtonText: {
    color: "#fff",
    fontSize: 11,
    fontWeight: "800",
  },
  historyList: {
    gap: 8,
    marginBottom: 20,
  },
  historyItemCardClean: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 12,
  },
  historyItemCardSuccess: {
    borderColor: "rgba(16, 185, 129, 0.25)",
  },
  historyIconBox: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  historyIconBoxSuccess: {
    backgroundColor: "rgba(16, 185, 129, 0.1)",
  },
  historyIconBoxNeutral: {
  },
  historyIconBoxAlert: {
    backgroundColor: "rgba(255, 68, 68, 0.1)",
  },
  historyInfoMain: {
    flex: 1,
  },
  historyTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  historyWeightGroup: {
    flexDirection: "row",
    alignItems: "baseline",
  },
  historyWeightValLarge: {
    fontSize: 16,
    fontWeight: "900",
    letterSpacing: -0.3,
  },
  historyWeightUnitText: {
    fontSize: 11,
    fontWeight: "700",
    marginLeft: 3,
  },
  diffPillClean: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  diffPillGreen: {
    backgroundColor: "rgba(16, 185, 129, 0.08)",
    borderColor: "rgba(16, 185, 129, 0.2)",
  },
  diffPillRed: {
    backgroundColor: "rgba(255, 68, 68, 0.08)",
    borderColor: "rgba(255, 68, 68, 0.2)",
  },
  diffPillGray: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  diffPillLabel: {
    fontSize: 10.5,
    fontWeight: "800",
  },
  diffPillLabelGreen: {
    color: "#10b981",
  },
  diffPillLabelRed: {
    color: "#ff4444",
  },
  diffPillLabelGray: {
    fontSize: 10.5,
    fontWeight: "700",
  },
  historyMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 4,
  },
  historyDateBlock: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  historyDateText: {
    fontSize: 11,
    fontWeight: "600",
  },
  historyNoteTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    maxWidth: 140,
  },
  historyNoteTagText: {
    fontSize: 10,
    fontWeight: "600",
  },
  historyDeleteAction: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  detailsCardClean: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    marginBottom: 20,
  },
  detailsCardTitle: {
    fontSize: 14,
    fontWeight: "900",
    marginBottom: 12,
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 6,
  },
  detailRowLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  detailRowLabel: {
    fontSize: 13,
    fontWeight: "600",
  },
  detailRowValue: {
    fontSize: 13,
    fontWeight: "800",
  },
  detailDivider: {
    height: 1,
    marginVertical: 4,
  },
  primaryActionButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#D90000",
    borderRadius: 16,
    paddingVertical: 15,
  },
  primaryActionButtonText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "900",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  modalSheet: {
    width: "100%",
    maxWidth: 420,
    borderRadius: 22,
    borderWidth: 1,
    padding: 20,
  },
  modalTopHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  modalTitleIconBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  modalHeaderTitle: {
    fontSize: 18,
    fontWeight: "900",
  },
  modalCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  modalDescription: {
    fontSize: 12,
    lineHeight: 16,
    marginBottom: 16,
  },
  inputGroup: {
    marginBottom: 14,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: "800",
    textTransform: "uppercase",
    marginBottom: 6,
  },
  fieldInput: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
  },
  fieldInputBig: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 20,
    fontWeight: "900",
  },
  modalActionsRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 10,
  },
  modalCancelBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: "center",
  },
  modalCancelBtnText: {
    fontSize: 13,
    fontWeight: "800",
  },
  modalSubmitBtn: {
    flex: 2,
    backgroundColor: "#D90000",
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: "center",
  },
  modalSubmitBtnText: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "900",
  },
});
