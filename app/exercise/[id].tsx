import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router, Stack, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppTheme } from "@/hooks/use-app-theme";
import { ExerciseItem, findExerciseByIdOrName, getYoutubeThumbnailUrl } from "@/services/exercise-store";

/** Destino do link de cada exercício no PDF do treino: abre a execução dentro do app. */
export default function ExerciseLinkScreen() {
  const { id, name, video } = useLocalSearchParams<{ id?: string; name?: string; video?: string }>();
  const key = decodeURIComponent(String(id ?? ""));
  const label = name ? String(name) : key;
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const [exercise, setExercise] = useState<ExerciseItem | null | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const found = (await findExerciseByIdOrName(key)) ?? (name ? await findExerciseByIdOrName(String(name)) : null);
      // fora da biblioteca: mostra o que veio no link (nome e vídeo do personal)
      const fallback: ExerciseItem | null = name
        ? { id: key, name: String(name), category: "Exercício", muscleGroups: [], tags: [], videoUrl: video ? String(video) : undefined, isSystem: false }
        : null;
      if (alive) setExercise(found ?? fallback);
    })();
    return () => {
      alive = false;
    };
  }, [key, name, video]);

  const back = () => (router.canGoBack() ? router.back() : router.replace("/"));
  const thumb = exercise ? exercise.thumbnailUrl || getYoutubeThumbnailUrl(exercise.videoUrl) : undefined;

  return (
    <View style={[styles.root, { backgroundColor: theme.background, paddingTop: insets.top + 8 }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <TouchableOpacity onPress={back} style={styles.back} accessibilityRole="button" accessibilityLabel="Voltar">
        <Ionicons name="chevron-back" size={22} color={theme.text} />
        <Text style={[styles.backText, { color: theme.text }]}>Voltar</Text>
      </TouchableOpacity>

      {exercise === undefined ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={theme.primary} />
      ) : exercise === null ? (
        <View style={styles.empty}>
          <Ionicons name="barbell-outline" size={36} color={theme.textMuted} />
          <Text style={[styles.title, { color: theme.text, textAlign: "center" }]}>{label || "Exercício"}</Text>
          <Text style={[styles.muted, { color: theme.textSecondary, textAlign: "center" }]}>
            Este exercício não está na biblioteca deste aparelho. Abra o treino para ver as séries.
          </Text>
          <TouchableOpacity style={[styles.cta, { backgroundColor: theme.primary }]} onPress={() => router.replace("/(tabs)/training" as never)}>
            <Text style={styles.ctaText}>Abrir meus treinos</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32, gap: 16 }}>
          {thumb ? (
            <TouchableOpacity
              disabled={!exercise.videoUrl}
              onPress={() => exercise.videoUrl && void WebBrowser.openBrowserAsync(exercise.videoUrl)}
              accessibilityRole="button"
              accessibilityLabel={`Assistir vídeo de ${exercise.name}`}
            >
              <Image source={{ uri: thumb }} style={styles.media} contentFit="cover" transition={200} />
              {exercise.videoUrl ? (
                <View style={styles.play}>
                  <Ionicons name="play" size={26} color="#fff" />
                </View>
              ) : null}
            </TouchableOpacity>
          ) : null}
          <View style={{ gap: 6 }}>
            <Text style={[styles.title, { color: theme.text }]}>{exercise.name}</Text>
            <Text style={[styles.muted, { color: theme.textSecondary }]}>
              {[exercise.category, ...(exercise.muscleGroups ?? []).filter((g) => g !== exercise.category)].join(" · ")}
            </Text>
          </View>
          {exercise.description ? <Text style={[styles.body, { color: theme.text }]}>{exercise.description}</Text> : null}
          {exercise.instructions ? (
            <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
              <Text style={[styles.cardTitle, { color: theme.text }]}>Como executar</Text>
              <Text style={[styles.body, { color: theme.textSecondary }]}>{exercise.instructions}</Text>
            </View>
          ) : null}
          {exercise.commonErrors?.length ? (
            <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
              <Text style={[styles.cardTitle, { color: theme.text }]}>Evite</Text>
              {exercise.commonErrors.map((e) => (
                <Text key={e} style={[styles.body, { color: theme.textSecondary }]}>• {e}</Text>
              ))}
            </View>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 18 },
  back: { flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 8, alignSelf: "flex-start" },
  backText: { fontSize: 15, fontWeight: "600" },
  media: { width: "100%", aspectRatio: 16 / 9, borderRadius: 16, backgroundColor: "#111" },
  play: {
    position: "absolute", alignSelf: "center", top: "38%", width: 56, height: 56, borderRadius: 28,
    backgroundColor: "rgba(0,0,0,0.55)", alignItems: "center", justifyContent: "center",
  },
  title: { fontSize: 24, fontWeight: "800" },
  muted: { fontSize: 14 },
  body: { fontSize: 15, lineHeight: 22 },
  card: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 8 },
  cardTitle: { fontSize: 15, fontWeight: "800" },
  empty: { alignItems: "center", gap: 12, marginTop: 60, paddingHorizontal: 12 },
  cta: { borderRadius: 999, paddingHorizontal: 20, paddingVertical: 12, marginTop: 8 },
  ctaText: { color: "#fff", fontWeight: "800" },
});
