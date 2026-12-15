import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StandardScreenHeader } from "@/components/StandardScreenHeader";
import { HomeReveal } from "@/components/home-motion";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useCurrentSession } from "@/hooks/use-current-session";
import { useTrainerBranding } from "@/hooks/use-trainer-branding";
import {
  type CheckinInput,
  checkinWeekKey,
  getCurrentWeekCheckin,
  saveWeeklyCheckin,
  weekRangeLabel,
} from "@/services/checkin-store";

type Theme = ReturnType<typeof useAppTheme>["theme"];
type ScaleKey = "sleep" | "energy" | "stress" | "diet" | "training";

const SCALES: { key: ScaleKey; label: string; low: string; high: string }[] = [
  { key: "sleep", label: "Sono", low: "Péssimo", high: "Ótimo" },
  { key: "energy", label: "Energia", low: "Sem energia", high: "Muita energia" },
  { key: "stress", label: "Estresse", low: "Tranquilo", high: "Muito estressado" },
  { key: "diet", label: "Alimentação / dieta", low: "Não segui", high: "Segui 100%" },
  { key: "training", label: "Aderência ao treino", low: "Faltei muito", high: "Fiz tudo" },
];
const PAIN_SPOTS = ["Lombar", "Joelho", "Ombro", "Cervical", "Quadril", "Punho"];

function Pills({
  values,
  selected,
  onSelect,
  color,
  theme,
  size,
  label,
  spread = true,
}: {
  values: number[];
  selected?: number;
  onSelect: (v: number) => void;
  color: string;
  theme: Theme;
  size: number;
  label: string;
  spread?: boolean;
}) {
  return (
    <View style={[styles.pillRow, !spread && { justifyContent: "flex-start" }]}>
      {values.map((v) => {
        const on = selected === v;
        return (
          <TouchableOpacity
            key={v}
            activeOpacity={0.75}
            onPress={() => onSelect(v)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${label} ${v}`}
            style={[
              styles.circle,
              { width: size, height: size, borderRadius: size / 2 },
              on ? { backgroundColor: color, borderColor: color } : { backgroundColor: theme.cardSecondary, borderColor: theme.cardBorder },
            ]}
          >
            <Text style={[styles.circleText, { color: on ? "#FFFFFF" : theme.text }]}>{v}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export default function StudentCheckinScreen() {
  const insets = useSafeAreaInsets();
  const { theme, isDark } = useAppTheme();
  const { primaryColor } = useTrainerBranding();
  const { session } = useCurrentSession();
  const studentId = session?.user.id;
  const block = isDark ? "#0E0E0E" : theme.cardSecondary;

  const [form, setForm] = useState<Partial<CheckinInput>>({ pain: { has: false } });
  const [weight, setWeight] = useState("");
  const [isEdit, setIsEdit] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const week = checkinWeekKey();

  useEffect(() => {
    if (!studentId) return;
    getCurrentWeekCheckin(studentId)
      .then((c) => {
        if (!c) return;
        setForm(c);
        setWeight(c.weightKg ? String(c.weightKg).replace(".", ",") : "");
        setIsEdit(true);
      })
      .finally(() => setLoading(false));
  }, [studentId]);

  const set = <K extends keyof CheckinInput>(k: K, v: CheckinInput[K]) => setForm((f) => ({ ...f, [k]: v }));
  const pain = form.pain ?? { has: false };
  const missing = SCALES.filter((s) => form[s.key] === undefined);
  const canSave = missing.length === 0 && (!pain.has || pain.intensity !== undefined);

  const back = () => (router.canGoBack() ? router.back() : router.replace("/(tabs)/student" as never));

  const save = async () => {
    if (!studentId || !canSave) return;
    setSaving(true);
    try {
      await saveWeeklyCheckin(studentId, { ...form, weightKg: weight ? (weight as unknown as number) : undefined });
      back();
    } catch {
      Alert.alert("Erro", "Não foi possível salvar o check-in. Tente novamente.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StandardScreenHeader
        title="Check-in da semana"
        subtitle={`Semana ${weekRangeLabel(week)}${isEdit ? " · editando" : ""}`}
        onBack={back}
        brandColor={primaryColor}
      />
      {loading && studentId ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={primaryColor} />
      ) : (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <ScrollView
            contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 120 }]}
            keyboardShouldPersistTaps="handled"
          >
            <HomeReveal index={0}>
              <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
                {SCALES.map((s, i) => (
                  <View key={s.key} style={[styles.field, i > 0 && styles.fieldGap]}>
                    <Text style={[styles.label, { color: theme.text }]}>{s.label}</Text>
                    <Pills
                      values={[1, 2, 3, 4, 5]}
                      selected={form[s.key] as number | undefined}
                      onSelect={(v) => set(s.key, v)}
                      color={primaryColor}
                      theme={theme}
                      size={46}
                      label={s.label}
                    />
                    <View style={styles.endpoints}>
                      <Text style={[styles.endText, { color: theme.textSecondary }]} numberOfLines={1}>{s.low}</Text>
                      <Text style={[styles.endText, styles.endRight, { color: theme.textSecondary }]} numberOfLines={1}>{s.high}</Text>
                    </View>
                  </View>
                ))}
              </View>
            </HomeReveal>

            <HomeReveal index={1}>
              <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
                <Text style={[styles.label, { color: theme.text }]}>Sentiu alguma dor?</Text>
                <View style={styles.toggleRow}>
                  {[false, true].map((has) => {
                    const on = pain.has === has;
                    return (
                      <TouchableOpacity
                        key={String(has)}
                        activeOpacity={0.75}
                        onPress={() => set("pain", has ? { has: true, location: pain.location, intensity: pain.intensity } : { has: false })}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: on }}
                        style={[
                          styles.toggle,
                          on ? { backgroundColor: primaryColor, borderColor: primaryColor } : { backgroundColor: theme.cardSecondary, borderColor: theme.cardBorder },
                        ]}
                      >
                        <Text style={[styles.toggleText, { color: on ? "#FFFFFF" : theme.text }]}>{has ? "Sim" : "Não"}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                {pain.has ? (
                  <View style={[styles.painBlock, { backgroundColor: block, borderColor: theme.cardBorder }]}>
                    <Text style={[styles.subLabel, { color: theme.textSecondary }]}>Onde?</Text>
                    <View style={styles.chips}>
                      {PAIN_SPOTS.map((spot) => {
                        const on = pain.location === spot;
                        return (
                          <TouchableOpacity
                            key={spot}
                            activeOpacity={0.75}
                            onPress={() => set("pain", { ...pain, location: on ? "" : spot })}
                            style={[styles.chip, on ? { backgroundColor: `${primaryColor}1F`, borderColor: primaryColor } : { borderColor: theme.cardBorder }]}
                          >
                            <Text style={[styles.chipText, { color: on ? primaryColor : theme.text }]}>{spot}</Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                    <TextInput
                      value={PAIN_SPOTS.includes(pain.location || "") ? "" : pain.location || ""}
                      onChangeText={(t) => set("pain", { ...pain, location: t })}
                      placeholder="Outro local"
                      placeholderTextColor={theme.textSecondary}
                      maxLength={60}
                      style={[styles.input, { color: theme.text, borderColor: theme.cardBorder, backgroundColor: theme.card }]}
                    />
                    <Text style={[styles.subLabel, { color: theme.textSecondary, marginTop: 12 }]}>Intensidade (0 a 10)</Text>
                    <Pills
                      values={[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]}
                      selected={pain.intensity}
                      onSelect={(v) => set("pain", { ...pain, intensity: v })}
                      color={primaryColor}
                      theme={theme}
                      size={38}
                      spread={false}
                      label="Intensidade da dor"
                    />
                  </View>
                ) : null}
              </View>
            </HomeReveal>

            <HomeReveal index={2}>
              <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
                <Text style={[styles.label, { color: theme.text }]}>Peso (opcional)</Text>
                <View style={[styles.weightRow, { borderColor: theme.cardBorder, backgroundColor: block }]}>
                  <TextInput
                    value={weight}
                    onChangeText={(t) => setWeight(t.replace(/[^0-9.,]/g, "").slice(0, 6))}
                    placeholder="Ex.: 74,5"
                    placeholderTextColor={theme.textSecondary}
                    keyboardType="decimal-pad"
                    style={[styles.weightInput, { color: theme.text }]}
                    accessibilityLabel="Peso em quilos"
                  />
                  <Text style={[styles.unit, { color: theme.textSecondary }]}>kg</Text>
                </View>
                <Text style={[styles.label, styles.fieldGap, { color: theme.text }]}>Comentário</Text>
                <TextInput
                  value={form.comment ?? ""}
                  onChangeText={(t) => set("comment", t)}
                  placeholder="Algo que seu personal deva saber?"
                  placeholderTextColor={theme.textSecondary}
                  multiline
                  maxLength={500}
                  style={[styles.input, styles.comment, { color: theme.text, borderColor: theme.cardBorder, backgroundColor: block }]}
                />
              </View>
            </HomeReveal>
          </ScrollView>

          <View style={[styles.footer, { paddingBottom: insets.bottom + 14, backgroundColor: theme.background, borderColor: theme.cardBorder }]}>
            {!canSave ? (
              <Text style={[styles.hint, { color: theme.textSecondary }]} numberOfLines={1}>
                {missing.length ? `Falta: ${missing.map((m) => m.label.split(" ")[0]).join(", ")}` : "Informe a intensidade da dor"}
              </Text>
            ) : null}
            <TouchableOpacity
              activeOpacity={0.75}
              disabled={!canSave || saving}
              onPress={save}
              accessibilityRole="button"
              style={[styles.save, { backgroundColor: primaryColor, opacity: canSave ? 1 : 0.45 }]}
            >
              {saving ? <ActivityIndicator color="#FFFFFF" /> : <Ionicons name="checkmark" size={18} color="#FFFFFF" />}
              <Text style={styles.saveText}>{isEdit ? "Atualizar check-in" : "Enviar check-in"}</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, gap: 14, width: "100%", maxWidth: 640, alignSelf: "center" },
  card: { borderWidth: 1, borderRadius: 20, padding: 16 },
  field: {},
  fieldGap: { marginTop: 18 },
  label: { fontSize: 15, fontWeight: "800", marginBottom: 10 },
  subLabel: { fontSize: 12.5, fontWeight: "700", marginBottom: 8 },
  pillRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "space-between" },
  circle: { borderWidth: 1, alignItems: "center", justifyContent: "center" },
  circleText: { fontSize: 15, fontWeight: "800" },
  endpoints: { flexDirection: "row", justifyContent: "space-between", marginTop: 6, gap: 12 },
  endText: { fontSize: 11.5, flexShrink: 1 },
  endRight: { textAlign: "right" },
  toggleRow: { flexDirection: "row", gap: 10 },
  toggle: { flex: 1, borderWidth: 1, borderRadius: 999, paddingVertical: 12, alignItems: "center" },
  toggleText: { fontSize: 14, fontWeight: "800" },
  painBlock: { marginTop: 14, borderWidth: 1, borderRadius: 18, padding: 12 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 10 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  chipText: { fontSize: 13, fontWeight: "700" },
  input: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  comment: { minHeight: 80, textAlignVertical: "top" },
  weightRow: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderRadius: 14, paddingHorizontal: 12 },
  weightInput: { flex: 1, fontSize: 16, fontWeight: "700", paddingVertical: 10 },
  unit: { fontSize: 14, fontWeight: "700" },
  footer: { paddingHorizontal: 16, paddingTop: 10, borderTopWidth: 1, gap: 6 },
  hint: { fontSize: 12, textAlign: "center" },
  save: { flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center", borderRadius: 999, paddingVertical: 15 },
  saveText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
});
