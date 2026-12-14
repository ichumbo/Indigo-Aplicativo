import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { useAppTheme } from "@/hooks/use-app-theme";
import type { WorkoutPhoto } from "@/services/workout-photos-store";

import { formatPhotoDate } from "./workout-photo-modals";

export function WorkoutPhotoGrid({
  photos,
  monthLabel,
  color,
  onOpen,
  onAdd,
}: {
  photos: WorkoutPhoto[];
  monthLabel: string;
  color: string;
  onOpen: (photo: WorkoutPhoto) => void;
  onAdd: () => void;
}) {
  const { theme } = useAppTheme();

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Text style={[styles.title, { color: theme.text }]}>Fotos dos treinos</Text>
        <Text style={[styles.month, { color: theme.textSecondary }]}>{monthLabel}</Text>
      </View>

      {photos.length === 0 ? (
        <TouchableOpacity
          activeOpacity={0.75}
          onPress={onAdd}
          style={[styles.empty, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
          accessibilityRole="button"
        >
          <View style={[styles.emptyIcon, { backgroundColor: `${color}1F` }]}>
            <Ionicons name="camera-outline" size={22} color={color} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.emptyTitle, { color: theme.text }]}>Nenhuma foto neste mês</Text>
            <Text style={[styles.emptyText, { color: theme.textSecondary }]}>Registre o treino com uma foto para ver sua evolução.</Text>
          </View>
          <Ionicons name="add-circle" size={26} color={color} />
        </TouchableOpacity>
      ) : (
        <View style={styles.grid}>
          {photos.map((p) => {
            const { date, time } = formatPhotoDate(p.takenAt);
            return (
              <TouchableOpacity
                key={p.id}
                activeOpacity={0.75}
                onPress={() => onOpen(p)}
                style={[styles.cell, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
                accessibilityRole="imagebutton"
                accessibilityLabel={`Foto de ${date} às ${time}${p.caption ? `: ${p.caption}` : ""}`}
              >
                <Image source={{ uri: p.uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={120} />
                <View style={styles.cellMeta}>
                  <Text style={styles.cellText}>{`${date} · ${time}`}</Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 16, marginTop: 26 },
  head: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", paddingHorizontal: 6, marginBottom: 12 },
  title: { fontSize: 18, fontWeight: "800" },
  month: { fontSize: 13, fontWeight: "600" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  cell: { width: "32.4%", aspectRatio: 1, borderRadius: 14, borderWidth: 1, overflow: "hidden", justifyContent: "flex-end" },
  cellMeta: { backgroundColor: "rgba(0,0,0,0.55)", paddingHorizontal: 6, paddingVertical: 3 },
  cellText: { color: "#FFFFFF", fontSize: 10.5, fontWeight: "600", fontVariant: ["tabular-nums"] },
  empty: { flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1, borderRadius: 18, padding: 14 },
  emptyIcon: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  emptyTitle: { fontSize: 15, fontWeight: "800" },
  emptyText: { fontSize: 12.5, lineHeight: 17, marginTop: 2 },
});
