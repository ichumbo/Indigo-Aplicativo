import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StandardScreenHeader } from "@/components/StandardScreenHeader";
import { HomeReveal } from "@/components/home-motion";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useCurrentSession } from "@/hooks/use-current-session";
import { useTrainerBranding } from "@/hooks/use-trainer-branding";
import { type MonthlyReportData, REPORT_MONTHS, loadMonthlyReport, shareMonthlyReportPdf } from "@/services/monthly-report";

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1)).replace(".", ",");

export default function TrainerStudentReportScreen() {
  const insets = useSafeAreaInsets();
  const { theme, isDark } = useAppTheme();
  const { primaryColor } = useTrainerBranding();
  const { session } = useCurrentSession();
  const params = useLocalSearchParams<{ studentId?: string }>();
  const studentId = (Array.isArray(params.studentId) ? params.studentId[0] : params.studentId) || undefined;
  const block = isDark ? "#0E0E0E" : theme.cardSecondary;

  const now = new Date();
  const [ym, setYm] = useState({ year: now.getFullYear(), month: now.getMonth() });
  const [data, setData] = useState<MonthlyReportData | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const isCurrent = ym.year === now.getFullYear() && ym.month === now.getMonth();

  useEffect(() => {
    if (!studentId || !session) return;
    let alive = true;
    setData(null);
    setError("");
    loadMonthlyReport({ studentId, ...ym })
      .then((r) => alive && setData(r.data))
      .catch(() => alive && setError("Não foi possível carregar os dados deste aluno."));
    return () => {
      alive = false;
    };
  }, [studentId, session, ym]);

  const shift = (delta: number) =>
    setYm(({ year, month }) => {
      const d = new Date(year, month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });

  const generate = async () => {
    if (!studentId) return;
    setBusy(true);
    try {
      await shareMonthlyReportPdf({ studentId, ...ym, trainerNote: note });
    } catch {
      Alert.alert("Erro", "Não foi possível gerar o PDF agora. Tente novamente.");
    } finally {
      setBusy(false);
    }
  };

  const records = data?.exercises.filter((e) => e.isRecord).length ?? 0;
  const stats = data
    ? [
        { icon: "calendar-outline" as const, value: `${data.trainedDays.length}/${data.goalDays}`, label: "dias treinados" },
        {
          icon: "scale-outline" as const,
          value: data.weightDelta !== undefined ? `${data.weightDelta > 0 ? "+" : ""}${fmt(data.weightDelta)} kg` : data.weights.length ? `${fmt(data.weights[0].weightKg)} kg` : "—",
          label: data.weightDelta !== undefined ? "variação de peso" : "peso",
        },
        { icon: "trophy-outline" as const, value: String(records), label: records === 1 ? "recorde" : "recordes" },
        { icon: "clipboard-outline" as const, value: String(data.checkins.length), label: "check-ins" },
      ]
    : [];

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StandardScreenHeader
        title="Relatório mensal"
        subtitle={data?.studentName || "PDF para enviar ao aluno"}
        onBack={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)" as never))}
        brandColor={primaryColor}
      />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 40 }]} keyboardShouldPersistTaps="handled">
        {!studentId ? (
          <Text style={[styles.empty, { color: theme.textSecondary }]}>Abra esta tela a partir de um aluno.</Text>
        ) : (
          <>
            <HomeReveal index={0}>
              <View style={[styles.monthBar, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
                <TouchableOpacity activeOpacity={0.75} onPress={() => shift(-1)} style={[styles.arrowBtn, { backgroundColor: `${primaryColor}1F` }]} accessibilityLabel="Mês anterior">
                  <Ionicons name="chevron-back" size={18} color={primaryColor} />
                </TouchableOpacity>
                <Text style={[styles.monthText, { color: theme.text }]} numberOfLines={1}>
                  {REPORT_MONTHS[ym.month]} {ym.year}
                </Text>
                <TouchableOpacity
                  activeOpacity={0.75}
                  disabled={isCurrent}
                  onPress={() => shift(1)}
                  style={[styles.arrowBtn, { backgroundColor: `${primaryColor}1F`, opacity: isCurrent ? 0.35 : 1 }]}
                  accessibilityLabel="Próximo mês"
                >
                  <Ionicons name="chevron-forward" size={18} color={primaryColor} />
                </TouchableOpacity>
              </View>
            </HomeReveal>

            <HomeReveal index={1}>
              <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
                <Text style={[styles.cardTitle, { color: theme.text }]}>Prévia</Text>
                {error ? (
                  <Text style={[styles.empty, { color: theme.textSecondary }]}>{error}</Text>
                ) : !data ? (
                  <ActivityIndicator color={primaryColor} style={{ marginVertical: 20 }} />
                ) : (
                  <>
                    <View style={styles.grid}>
                      {stats.map((s) => (
                        <View key={s.label} style={[styles.stat, { backgroundColor: block, borderColor: theme.cardBorder }]}>
                          <View style={[styles.statIcon, { backgroundColor: `${primaryColor}1F` }]}>
                            <Ionicons name={s.icon} size={16} color={primaryColor} />
                          </View>
                          <Text style={[styles.statValue, { color: theme.text }]} numberOfLines={1} adjustsFontSizeToFit>{s.value}</Text>
                          <Text style={[styles.statLabel, { color: theme.textSecondary }]} numberOfLines={1}>{s.label}</Text>
                        </View>
                      ))}
                    </View>
                    {data.exercises.slice(0, 4).map((e) => (
                      <View key={e.exerciseName} style={[styles.exRow, { borderColor: theme.cardBorder }]}>
                        <Text style={[styles.exName, { color: theme.text }]} numberOfLines={1}>{e.exerciseName}</Text>
                        <Text style={[styles.exLoad, { color: e.isRecord ? primaryColor : theme.textSecondary }]}>
                          {fmt(e.load)} {e.unit}
                        </Text>
                      </View>
                    ))}
                    <Text style={[styles.hint, { color: theme.textSecondary }]}>
                      O PDF inclui calendário do mês, gráfico de peso, cargas, hidratação e check-ins.
                    </Text>
                  </>
                )}
              </View>
            </HomeReveal>

            <HomeReveal index={2}>
              <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
                <Text style={[styles.cardTitle, { color: theme.text }]}>Observação do personal</Text>
                <TextInput
                  value={note}
                  onChangeText={setNote}
                  placeholder="Opcional. Ex.: ótima constância, vamos subir as cargas de agachamento."
                  placeholderTextColor={theme.textSecondary}
                  multiline
                  maxLength={800}
                  style={[styles.input, { color: theme.text, borderColor: theme.cardBorder, backgroundColor: block }]}
                />
              </View>
            </HomeReveal>

            <HomeReveal index={3}>
              <TouchableOpacity
                activeOpacity={0.75}
                disabled={busy || !data}
                onPress={generate}
                accessibilityRole="button"
                style={[styles.cta, { backgroundColor: primaryColor, opacity: busy || !data ? 0.5 : 1 }]}
              >
                {busy ? <ActivityIndicator color="#FFFFFF" /> : <Ionicons name="share-outline" size={18} color="#FFFFFF" />}
                <Text style={styles.ctaText} numberOfLines={1}>Gerar PDF e compartilhar</Text>
              </TouchableOpacity>
            </HomeReveal>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, gap: 14, width: "100%", maxWidth: 640, alignSelf: "center" },
  empty: { textAlign: "center", marginVertical: 24, fontSize: 14 },
  monthBar: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderRadius: 20, padding: 10, gap: 10 },
  arrowBtn: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  monthText: { flex: 1, textAlign: "center", fontSize: 16, fontWeight: "800" },
  card: { borderWidth: 1, borderRadius: 20, padding: 16 },
  cardTitle: { fontSize: 15, fontWeight: "800", marginBottom: 12 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 6 },
  stat: { flexBasis: "47%", flexGrow: 1, borderWidth: 1, borderRadius: 18, padding: 12, gap: 4, minWidth: 0 },
  statIcon: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  statValue: { fontSize: 18, fontWeight: "800" },
  statLabel: { fontSize: 12 },
  exRow: { flexDirection: "row", justifyContent: "space-between", gap: 12, paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth },
  exName: { flex: 1, fontSize: 13.5, fontWeight: "600" },
  exLoad: { fontSize: 13.5, fontWeight: "800" },
  hint: { fontSize: 12, marginTop: 10, lineHeight: 17 },
  input: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, minHeight: 90, textAlignVertical: "top" },
  cta: { flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center", borderRadius: 999, paddingVertical: 15, paddingHorizontal: 16 },
  ctaText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800", flexShrink: 1 },
});
