import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { PressScale } from "@/components/home-motion";
import { useAppTheme } from "@/hooks/use-app-theme";
import {
  HydrationDay,
  WeightEntry,
  buildWeeklySummary,
  shouldShowWeeklySummary,
} from "@/services/weekly-summary-service";

// Mesmas chaves usadas por services/hydration-service.ts e app/weight-progress.tsx
const HYDRATION_KEY = "@dragoncorp/hydration_records_v2";
const WEIGHT_KEY = "@dragoncorp/weight_progress_store/v2";

export function WeeklySummaryCard({
  trainedKeys,
  trainingsGoal,
  waterGoalMl,
  trainerNote,
  color,
  onOpenActivity,
}: {
  trainedKeys: string[];
  trainingsGoal: number;
  waterGoalMl: number;
  trainerNote?: string | null;
  color: string;
  onOpenActivity: () => void;
}) {
  const { theme } = useAppTheme();
  const [hydration, setHydration] = useState<Record<string, HydrationDay>>({});
  const [weights, setWeights] = useState<WeightEntry[]>([]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [h, w] = await Promise.all([AsyncStorage.getItem(HYDRATION_KEY), AsyncStorage.getItem(WEIGHT_KEY)]);
        if (!alive) return;
        setHydration(h ? JSON.parse(h) : {});
        const parsed = w ? JSON.parse(w) : null;
        setWeights(Array.isArray(parsed?.records) ? parsed.records : []);
      } catch {
        // sem dados: card mostra estado vazio
      }
    })();
    return () => {
      alive = false;
    };
  }, [trainedKeys]);

  const now = useMemo(() => new Date(), []);
  const visible = shouldShowWeeklySummary(now, trainedKeys);
  const s = useMemo(
    () => buildWeeklySummary({ now, trainedKeys, trainingsGoal, hydrationByDay: hydration, waterGoalMl, weights, trainerNote }),
    [now, trainedKeys, trainingsGoal, hydration, waterGoalMl, weights, trainerNote]
  );

  if (!visible) return null;

  const deltaText =
    s.weightDelta === null
      ? s.weightEnd !== null
        ? `${s.weightEnd.toFixed(1).replace(".", ",")} kg`
        : "–"
      : `${s.weightDelta > 0 ? "+" : ""}${s.weightDelta.toFixed(1).replace(".", ",")} kg`;

  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
      <View style={styles.head}>
        <View style={[styles.iconBox, { backgroundColor: `${color}1F` }]}>
          <Ionicons name="calendar-outline" size={18} color={color} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: theme.text }]}>Resumo da semana</Text>
          <Text style={[styles.sub, { color: theme.textSecondary }]}>{s.label}</Text>
        </View>
      </View>

      {s.hasData ? (
        <View style={styles.stats}>
          <Stat
            label="Treinos"
            value={s.trainingsGoal ? `${s.trainingsDone}/${s.trainingsGoal}` : String(s.trainingsDone)}
            hint={s.trainingsGoal && s.trainingsDone >= s.trainingsGoal ? "Meta batida" : "da meta"}
            color={color}
          />
          <Stat
            label="Água/dia"
            value={s.waterAvgMl !== null ? `${(s.waterAvgMl / 1000).toFixed(1).replace(".", ",")} L` : "–"}
            hint={`meta ${(s.waterGoalMl / 1000).toFixed(1).replace(".", ",")} L`}
            color={color}
          />
          <Stat label="Peso" value={deltaText} hint={s.weightEnd === null ? "sem registro" : "na semana"} color={color} />
        </View>
      ) : (
        <Text style={[styles.empty, { color: theme.textSecondary }]}>
          Semana sem registros. Treine, beba água e anote o peso para ver seu resumo aqui.
        </Text>
      )}

      {s.trainerNote ? (
        <View style={styles.note}>
          <Text style={[styles.noteLabel, { color }]}>Recado do personal</Text>
          <Text style={[styles.noteText, { color: theme.text }]} numberOfLines={4}>
            {s.trainerNote}
          </Text>
        </View>
      ) : null}

      <PressScale style={[styles.btn, { borderColor: theme.cardBorder }]} onPress={onOpenActivity} accessibilityLabel="Ver minha atividade">
        <Text style={[styles.btnText, { color: theme.text }]}>Ver minha atividade</Text>
        <Ionicons name="arrow-forward" size={15} color={color} />
      </PressScale>
    </View>
  );
}

function Stat({ label, value, hint, color }: { label: string; value: string; hint: string; color: string }) {
  const { theme } = useAppTheme();
  return (
    <View style={styles.stat}>
      <Text style={[styles.statLabel, { color: theme.textMuted }]}>{label}</Text>
      <Text style={[styles.statValue, { color: theme.text }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={[styles.statHint, { color }]} numberOfLines={1}>
        {hint}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 20, padding: 16, marginTop: 14, marginBottom: 4 },
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  iconBox: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 16, fontWeight: "800" },
  sub: { fontSize: 12.5, marginTop: 2 },
  stats: { flexDirection: "row", gap: 8, marginTop: 14 },
  stat: { flex: 1, backgroundColor: "#0E0E0E", borderRadius: 14, paddingVertical: 12, paddingHorizontal: 10 },
  statLabel: { fontSize: 11, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.4 },
  statValue: { fontSize: 18, fontWeight: "900", marginTop: 4, fontVariant: ["tabular-nums"] },
  statHint: { fontSize: 11, fontWeight: "700", marginTop: 2 },
  empty: { fontSize: 13.5, lineHeight: 19, marginTop: 12 },
  note: { backgroundColor: "#0E0E0E", borderRadius: 14, padding: 12, marginTop: 10 },
  noteLabel: { fontSize: 11, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.4 },
  noteText: { fontSize: 13.5, lineHeight: 19, marginTop: 4 },
  btn: { marginTop: 14, height: 44, borderRadius: 999, borderWidth: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  btnText: { fontSize: 14, fontWeight: "800" },
});
