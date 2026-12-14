import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useEffect, useRef, useState } from "react";
import {
  Alert,
  Animated,
  Keyboard,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from "react-native";

import { recordWaterIntake } from "@/services/hydration-service";
import { useAppTheme } from "@/hooks/use-app-theme";

interface WaterCardProps {
  aguaBebida: number;
  metaAgua: number;
  setAguaBebida: (value: number | ((prev: number) => number)) => void;
  onPress?: () => void;
}

const WATER = "#2EA8FF";

/** Gomo da barra: enche com uma transição curta quando um copo entra. */
function WaterSegment({ filled, track }: { filled: boolean; track: string }) {
  const v = useRef(new Animated.Value(filled ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: filled ? 1 : 0, duration: 320, useNativeDriver: true }).start();
  }, [filled, v]);
  return (
    <View style={[styles.mSeg, { backgroundColor: track }]}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: WATER, opacity: v, borderRadius: 999 }]} />
    </View>
  );
}

const PRESET_AMOUNTS = [150, 250, 300, 500, 750];

export default function WaterCard({
  aguaBebida,
  metaAgua,
  setAguaBebida,
  onPress,
}: WaterCardProps) {
  const { theme } = useAppTheme();
  const [modalVisible, setModalVisible] = useState(false);
  const [waterAmount, setWaterAmount] = useState("");
  const [lastAdded, setLastAdded] = useState<number | null>(null);

  const safeMeta = metaAgua > 0 ? metaAgua : 2000;
  const progressPercent = Math.min(100, Math.max(0, Math.round((aguaBebida / safeMeta) * 100)));
  const remainingMl = Math.max(0, safeMeta - aguaBebida);

  const handleAddWater = (amount: number, source: "cup" | "bottle" | "shaker" | "custom" = "cup") => {
    if (amount <= 0) return;
    setAguaBebida((prev) => prev + amount);
    setLastAdded(amount);
    void recordWaterIntake(amount, source);
  };

  const handleCustomSubmit = () => {
    const amount = parseInt(waterAmount, 10);
    if (amount > 0 && amount <= 5000) {
      handleAddWater(amount, "custom");
      setWaterAmount("");
      setModalVisible(false);
    } else {
      Alert.alert("Valor inválido", "Informe uma quantidade válida em ml (ex: 350).");
    }
  };

  const handleUndoLast = () => {
    if (lastAdded && lastAdded > 0) {
      setAguaBebida((prev) => Math.max(0, prev - lastAdded));
      setLastAdded(null);
    }
  };

  const segments = Math.max(4, Math.min(12, Math.round(safeMeta / 250)));
  const filledSegments = Math.min(segments, Math.floor((aguaBebida / safeMeta) * segments));
  const goalReached = progressPercent >= 100;

  const quickAdd = (amount: number) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    handleAddWater(amount, amount >= 500 ? "bottle" : "cup");
  };

  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
      <TouchableOpacity style={styles.mHeader} onPress={onPress} activeOpacity={0.7} accessibilityRole="button">
        <View style={styles.mTitleRow}>
          <Ionicons name="water" size={16} color={WATER} />
          <Text style={[styles.mTitle, { color: theme.text }]}>Hidratação</Text>
        </View>
        <View style={styles.mTitleRow}>
          <Text style={[styles.mPercent, { color: goalReached ? WATER : theme.textSecondary }]}>
            {goalReached ? "Meta batida" : `${progressPercent}%`}
          </Text>
          {onPress ? <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} /> : null}
        </View>
      </TouchableOpacity>

      <View style={styles.mAmountRow}>
        <Text style={[styles.mAmount, { color: theme.text }]}>{aguaBebida.toLocaleString("pt-BR")}</Text>
        <Text style={[styles.mGoal, { color: theme.textSecondary }]}> / {safeMeta.toLocaleString("pt-BR")} ml</Text>
      </View>

      <View style={styles.mSegments} accessible accessibilityLabel={`${filledSegments} de ${segments} copos`}>
        {Array.from({ length: segments }, (_, i) => (
          <WaterSegment key={i} filled={i < filledSegments} track={theme.cardBorder} />
        ))}
      </View>

      <View style={styles.mActions}>
        {lastAdded ? (
          <TouchableOpacity onPress={handleUndoLast} hitSlop={8} activeOpacity={0.7} style={styles.mUndo}>
            <Ionicons name="arrow-undo" size={13} color={theme.textSecondary} />
            <Text style={[styles.mUndoText, { color: theme.textSecondary }]}>Desfazer</Text>
          </TouchableOpacity>
        ) : (
          <Text style={[styles.mHint, { color: theme.textSecondary }]}>
            {goalReached ? "Boa! Continue se hidratando." : `Faltam ${remainingMl.toLocaleString("pt-BR")} ml`}
          </Text>
        )}
        <View style={styles.mButtons}>
          {[250, 500].map((amt) => (
            <TouchableOpacity
              key={amt}
              style={[styles.mPill, { borderColor: theme.cardBorder }]}
              onPress={() => quickAdd(amt)}
              activeOpacity={0.7}
              accessibilityLabel={`Adicionar ${amt} ml`}
            >
              <Text style={[styles.mPillText, { color: theme.text }]}>+{amt}</Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity
            style={[styles.mPlus, { backgroundColor: WATER }]}
            onPress={() => setModalVisible(true)}
            activeOpacity={0.8}
            accessibilityLabel="Outra quantidade"
          >
            <Ionicons name="add" size={18} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </View>

      {/* MODAL DE VALOR PERSONALIZADO */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}
      >
        <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
          <View style={styles.modalOverlay}>
            <TouchableWithoutFeedback onPress={() => {}}>
              <View style={[styles.modalContentCard, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
                <View style={styles.modalTopRow}>
                  <View style={styles.modalTitleBlock}>
                    <Ionicons name="water" size={18} color="#00A3FF" />
                    <Text style={[styles.modalHeaderTitle, { color: theme.text }]}>Registrar Água</Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => {
                      setModalVisible(false);
                      setWaterAmount("");
                    }}
                    style={[styles.modalCloseBtn, { backgroundColor: theme.cardSecondary }]}
                  >
                    <Ionicons name="close" size={18} color={theme.text} />
                  </TouchableOpacity>
                </View>

                <Text style={[styles.modalSubtitleText, { color: theme.textSecondary }]}>Escolha um valor pré-definido:</Text>

                <View style={styles.presetsGrid}>
                  {PRESET_AMOUNTS.map((amt) => (
                    <TouchableOpacity
                      key={amt}
                      style={[styles.presetChip, { backgroundColor: theme.cardSecondary, borderColor: theme.cardBorder }]}
                      onPress={() => {
                        handleAddWater(amt, "custom");
                        setModalVisible(false);
                      }}
                      activeOpacity={0.8}
                    >
                      <Text style={[styles.presetChipText, { color: theme.text }]}>+{amt} ml</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={[styles.modalSubtitleText, { color: theme.textSecondary }]}>Ou digite a quantidade exata:</Text>

                <View style={[styles.inputRow, { backgroundColor: theme.inputBackground, borderColor: theme.inputBorder }]}>
                  <TextInput
                    style={[styles.customTextInput, { color: theme.text }]}
                    placeholder="Ex: 350"
                    placeholderTextColor="#71717A"
                    value={waterAmount}
                    onChangeText={setWaterAmount}
                    keyboardType="numeric"
                    returnKeyType="done"
                    onSubmitEditing={Keyboard.dismiss}
                    autoFocus
                  />
                  <Text style={[styles.inputUnitLabel, { color: theme.textMuted }]}>ml</Text>
                </View>

                <View style={styles.modalButtonsRow}>
                  <TouchableOpacity
                    style={[styles.modalCancelButton, { backgroundColor: theme.cardSecondary, borderColor: theme.cardBorder, borderWidth: 1 }]}
                    onPress={() => {
                      setModalVisible(false);
                      setWaterAmount("");
                    }}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.modalCancelButtonText, { color: theme.textSecondary }]}>Cancelar</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.modalConfirmButton}
                    onPress={handleCustomSubmit}
                    activeOpacity={0.84}
                  >
                    <Text style={styles.modalConfirmButtonText}>Registrar</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  mHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  mTitleRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  mTitle: { fontSize: 16, fontWeight: "700" },
  mPercent: { fontSize: 13, fontWeight: "700" },
  mAmountRow: { flexDirection: "row", alignItems: "baseline", marginTop: 14 },
  mSegments: { flexDirection: "row", gap: 5, marginTop: 12 },
  mSeg: { flex: 1, height: 8, borderRadius: 999, overflow: "hidden" },
  mAmount: { fontSize: 32, fontWeight: "800", letterSpacing: -0.8 },
  mGoal: { fontSize: 15, fontWeight: "600" },
  mActions: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 16, gap: 10 },
  mHint: { flex: 1, fontSize: 13, fontWeight: "500" },
  mUndo: { flex: 1, flexDirection: "row", alignItems: "center", gap: 5 },
  mUndoText: { fontSize: 13, fontWeight: "600" },
  mButtons: { flexDirection: "row", alignItems: "center", gap: 8 },
  mPill: { borderWidth: 1, borderRadius: 999, paddingVertical: 8, paddingHorizontal: 14 },
  mPillText: { fontSize: 14, fontWeight: "700" },
  mPlus: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  card: {
    backgroundColor: "#141414",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#242424",
    padding: 16,
    marginTop: 12,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  waterIconContainer: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: "rgba(0, 163, 255, 0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  cardTitle: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "900",
    letterSpacing: -0.3,
  },
  cardSubtitle: {
    color: "#777777",
    fontSize: 11,
    fontWeight: "600",
    marginTop: 1,
  },
  highlightText: {
    color: "#CCCCCC",
    fontWeight: "800",
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
  },
  percentageBadge: {
    backgroundColor: "rgba(0, 163, 255, 0.12)",
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "rgba(0, 163, 255, 0.25)",
  },
  percentageText: {
    color: "#00A3FF",
    fontSize: 12,
    fontWeight: "900",
  },
  mainContentRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginBottom: 12,
  },
  bottleClickZone: {
    paddingVertical: 4,
  },
  metricsColumn: {
    flex: 1,
  },
  kpiContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#101010",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#202020",
    paddingVertical: 9,
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  kpiBox: {
    flex: 1,
    alignItems: "center",
  },
  kpiLabel: {
    color: "#666666",
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    marginBottom: 2,
  },
  kpiValueRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 2,
  },
  kpiNumber: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "900",
    letterSpacing: -0.4,
  },
  kpiNumberCyan: {
    color: "#00A3FF",
  },
  kpiUnit: {
    color: "#777777",
    fontSize: 10,
    fontWeight: "700",
  },
  kpiDivider: {
    width: 1,
    height: 24,
    backgroundColor: "#242424",
    marginHorizontal: 4,
  },
  insightBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#101010",
    borderRadius: 10,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: "#1e1e1e",
  },
  insightText: {
    flex: 1,
    color: "#888888",
    fontSize: 10.5,
    fontWeight: "600",
    lineHeight: 14,
  },
  actionsSection: {
    borderTopWidth: 1,
    borderTopColor: "#1e1e1e",
    paddingTop: 10,
  },
  actionsHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  actionsSectionTitle: {
    color: "#666666",
    fontSize: 9.5,
    fontWeight: "800",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  undoBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  undoBtnText: {
    color: "#888888",
    fontSize: 10,
    fontWeight: "700",
  },
  actionButtonsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  quickAddPill: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    backgroundColor: "#101010",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#242424",
    paddingVertical: 8,
  },
  quickAddPillText: {
    color: "#CCCCCC",
    fontSize: 11,
    fontWeight: "800",
  },
  customAddButton: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: "#00A3FF",
    alignItems: "center",
    justifyContent: "center",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.8)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  modalContentCard: {
    width: "100%",
    maxWidth: 400,
    backgroundColor: "#161616",
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: "#2a2a2a",
  },
  modalTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  modalTitleBlock: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  modalHeaderTitle: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "900",
  },
  modalCloseBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#222222",
    alignItems: "center",
    justifyContent: "center",
  },
  modalSubtitleText: {
    color: "#888888",
    fontSize: 11,
    fontWeight: "700",
    marginBottom: 8,
  },
  presetsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 16,
  },
  presetChip: {
    flex: 1,
    minWidth: "28%",
    backgroundColor: "#101010",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#262626",
    paddingVertical: 9,
    alignItems: "center",
  },
  presetChipText: {
    color: "#00A3FF",
    fontSize: 12,
    fontWeight: "800",
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#101010",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#262626",
    paddingHorizontal: 12,
    marginBottom: 18,
  },
  customTextInput: {
    flex: 1,
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "900",
    paddingVertical: 10,
  },
  inputUnitLabel: {
    color: "#777777",
    fontSize: 13,
    fontWeight: "800",
  },
  modalButtonsRow: {
    flexDirection: "row",
    gap: 10,
  },
  modalCancelButton: {
    flex: 1,
    backgroundColor: "#222222",
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
  modalCancelButtonText: {
    color: "#888888",
    fontSize: 13,
    fontWeight: "800",
  },
  modalConfirmButton: {
    flex: 2,
    backgroundColor: "#00A3FF",
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
  modalConfirmButtonText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "900",
  },
});
