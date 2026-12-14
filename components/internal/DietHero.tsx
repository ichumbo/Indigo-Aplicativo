import { StyleSheet, Text, View } from "react-native";

import { internalStyles as i } from "./ui";

type Diet = { dailyCalories: number; proteinGrams: number; carbsGrams: number; fatsGrams: number };

/** Hero vermelho: meta calórica + macros com barra de participação nas calorias. */
export function DietHero({ diet, accent }: { diet: Diet; accent: string }) {
  const kcal = diet.dailyCalories || 1;
  const macros = [
    { label: "PROTEÍNA", g: diet.proteinGrams, kcal: diet.proteinGrams * 4 },
    { label: "CARBO", g: diet.carbsGrams, kcal: diet.carbsGrams * 4 },
    { label: "GORDURA", g: diet.fatsGrams, kcal: diet.fatsGrams * 9 },
  ];

  return (
    <View style={[i.hero, { backgroundColor: accent }]}>
      <Text style={i.eyebrow}>META DIÁRIA</Text>
      <View style={styles.valueRow}>
        <Text style={styles.value} numberOfLines={1}>
          {diet.dailyCalories.toLocaleString("pt-BR")}
        </Text>
        <Text style={styles.unit}>kcal</Text>
      </View>

      <View style={[i.darkBlock, styles.block]}>
        {macros.map((m) => {
          const pct = Math.min(100, Math.round((m.kcal / kcal) * 100));
          return (
            <View key={m.label} style={styles.macro}>
              <View style={styles.macroHead}>
                <Text style={i.darkCap}>{m.label}</Text>
                <Text style={styles.macroVal}>
                  {m.g}
                  <Text style={styles.macroUnit}> g</Text>
                  <Text style={styles.macroPct}>  {pct}%</Text>
                </Text>
              </View>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${pct}%`, backgroundColor: accent }]} />
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  valueRow: { flexDirection: "row", alignItems: "flex-end", gap: 6, marginTop: 6 },
  value: { color: "#fff", fontSize: 54, fontWeight: "800", letterSpacing: -1.5, lineHeight: 60 },
  unit: { color: "#fff", fontSize: 20, fontWeight: "700", marginBottom: 10 },
  block: { marginTop: 16, gap: 14 },
  macro: { gap: 8 },
  macroHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  macroVal: { color: "#fff", fontSize: 15, fontWeight: "800" },
  macroUnit: { fontSize: 12, fontWeight: "700", color: "rgba(255,255,255,0.7)" },
  macroPct: { fontSize: 11, fontWeight: "700", color: "rgba(255,255,255,0.5)" },
  track: { height: 6, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.12)", overflow: "hidden" },
  fill: { height: 6, borderRadius: 999 },
});
