import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { router, useFocusEffect } from "expo-router";
import React, { useCallback, useMemo, useRef, useState } from "react";
import { Animated, Pressable, ScrollView, Share, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useCurrentSession } from "@/hooks/use-current-session";
import { useTrainerBranding } from "@/hooks/use-trainer-branding";
import {
  MONTH_NAMES,
  WEEKDAY_LABELS,
  buildMonthGrid,
  dateKey,
  trainedInMonth,
  weeksInARow,
} from "@/services/activity-calendar-service";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getStudentHomeDashboard } from "@/services/student-home-store";
import { captureImageFromCamera, pickImageFromGallery } from "@/services/media-picker-service";
import {
  type WorkoutPhoto,
  addWorkoutPhoto,
  listWorkoutPhotos,
  photoDateKey,
  photosInMonth,
  removeWorkoutPhoto,
} from "@/services/workout-photos-store";
import { PhotoThumb, WorkoutPhotoGrid } from "@/components/workout-photos/workout-photo-grid";
import { PhotoConfirmModal, PhotoSourceSheet, PhotoViewer, formatPhotoDate } from "@/components/workout-photos/workout-photo-modals";

const historyKey = (studentId: string) => `@dragoncorp/student_checkin_history:${studentId}`;

async function readCheckins(studentId: string): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(historyKey(studentId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

async function addCheckin(studentId: string, key: string) {
  const current = await readCheckins(studentId);
  if (current.includes(key)) return;
  await AsyncStorage.setItem(historyKey(studentId), JSON.stringify([...current, key].sort()));
}

/** Dias de treino: check-ins confirmados + dias com séries registradas + execuções concluídas. */
async function loadTrainedKeys(studentId: string): Promise<string[]> {
  const [dashboard, checkins] = await Promise.all([getStudentHomeDashboard(studentId), readCheckins(studentId)]);
  const keys = new Set<string>(checkins);
  dashboard.profile.executedSets?.forEach((set) => {
    const k = set.date?.split("T")[0];
    if (k) keys.add(k);
  });
  dashboard.training?.executions?.forEach((execution) => {
    if (execution.status !== "completed") return;
    const d = new Date(execution.finishedAt ?? execution.startedAt);
    keys.add(dateKey(d));
  });
  return [...keys].sort();
}

function longDate(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const weekday = date.toLocaleDateString("pt-BR", { weekday: "long" });
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}, ${d} de ${MONTH_NAMES[m - 1].toLowerCase()}`;
}

function DayDot({
  day,
  trained,
  isToday,
  inMonth,
  color,
  hasPhoto,
}: {
  day: number;
  trained: boolean;
  isToday: boolean;
  inMonth: boolean;
  color: string;
  hasPhoto?: boolean;
}) {
  return (
    <View
      style={[
        styles.dot,
        { backgroundColor: inMonth ? "#2C2C30" : "transparent" },
        trained && { backgroundColor: color },
        isToday && !trained && { borderColor: color, borderWidth: 1.5 },
      ]}
      accessible
      accessibilityLabel={`Dia ${day}${trained ? ", treinou" : ""}${hasPhoto ? ", com foto" : ""}${isToday ? ", hoje" : ""}`}
    >
      {hasPhoto ? (
        <View style={[styles.photoBadge, { borderColor: color }]}>
          <Ionicons name="camera" size={8} color={color} />
        </View>
      ) : null}
      {trained ? (
        <Ionicons name="checkmark" size={16} color="#FFFFFF" />
      ) : (
        <Text style={[styles.dotText, { color: inMonth ? "#FFFFFF" : "rgba(255,255,255,0.22)" }]}>{day}</Text>
      )}
    </View>
  );
}

export default function StudentActivityScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useAppTheme();
  const { session } = useCurrentSession();
  const { primaryColor } = useTrainerBranding();
  const color = primaryColor || theme.primary;
  const today = useMemo(() => new Date(), []);
  const [month, setMonth] = useState({ y: today.getFullYear(), m: today.getMonth() });
  const [trainedKeys, setTrainedKeys] = useState<string[]>([]);
  const [photos, setPhotos] = useState<WorkoutPhoto[]>([]);
  const [sourceOpen, setSourceOpen] = useState(false);
  const [pendingUri, setPendingUri] = useState<string | null>(null);
  const [viewing, setViewing] = useState<WorkoutPhoto | null>(null);
  const fade = useRef(new Animated.Value(1)).current;
  const pop = useRef(new Animated.Value(1)).current;

  const load = useCallback(() => {
    if (!session) return;
    loadTrainedKeys(session.user.id)
      .then(setTrainedKeys)
      .catch(() => undefined);
    listWorkoutPhotos(session.user.id)
      .then(setPhotos)
      .catch(() => undefined);
  }, [session]);

  useFocusEffect(load);

  const weeks = useMemo(() => buildMonthGrid(month.y, month.m, trainedKeys, today), [month, trainedKeys, today]);
  const inMonth = useMemo(() => trainedInMonth(trainedKeys, month.y, month.m), [trainedKeys, month]);
  const streakWeeks = useMemo(() => weeksInARow(trainedKeys, today), [trainedKeys, today]);
  const isCurrentMonth = month.y === today.getFullYear() && month.m === today.getMonth();
  const trainedToday = trainedKeys.includes(dateKey(today));
  const monthPhotos = useMemo(() => photosInMonth(photos, month.y, month.m), [photos, month]);
  const photosByDay = useMemo(() => {
    const map = new Map<string, WorkoutPhoto[]>();
    for (const p of photos) {
      const k = photoDateKey(p.takenAt);
      const arr = map.get(k);
      if (arr) arr.push(p);
      else map.set(k, [p]);
    }
    return map;
  }, [photos]);
  // Dias com foto também contam como dia treinado no histórico do mês
  const historyKeys = useMemo(() => {
    const set = new Set(inMonth);
    monthPhotos.forEach((p) => set.add(photoDateKey(p.takenAt)));
    return [...set].sort().reverse();
  }, [inMonth, monthPhotos]);

  const pickPhoto = async (source: "camera" | "gallery") => {
    setSourceOpen(false);
    const opts = { quality: 0.7, allowsEditing: false };
    const result = source === "camera" ? await captureImageFromCamera(opts) : await pickImageFromGallery(opts);
    const asset = result && !result.canceled ? result.assets?.[0] : undefined;
    if (asset?.uri) setPendingUri(asset.uri);
  };

  const savePhoto = async (caption: string) => {
    if (!session || !pendingUri) return;
    const now = new Date();
    const photo = await addWorkoutPhoto(session.user.id, { sourceUri: pendingUri, caption, takenAt: now });
    await addCheckin(session.user.id, dateKey(now));
    setPendingUri(null);
    setPhotos((prev) => [photo, ...prev]);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    setMonth({ y: now.getFullYear(), m: now.getMonth() });
    load();
  };

  const deletePhoto = async (photo: WorkoutPhoto) => {
    if (!session) return;
    await removeWorkoutPhoto(session.user.id, photo.id);
    setPhotos((prev) => prev.filter((p) => p.id !== photo.id));
    setViewing(null);
  };

  const changeMonth = (delta: number) => {
    if (delta > 0 && isCurrentMonth) return;
    void Haptics.selectionAsync().catch(() => undefined);
    Animated.timing(fade, { toValue: 0, duration: 110, useNativeDriver: true }).start(() => {
      setMonth(({ y, m }) => {
        const d = new Date(y, m + delta, 1);
        return { y: d.getFullYear(), m: d.getMonth() };
      });
      Animated.timing(fade, { toValue: 1, duration: 180, useNativeDriver: true }).start();
    });
  };

  const registerToday = async () => {
    if (!session || trainedToday) return;
    await addCheckin(session.user.id, dateKey(today));
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    Animated.sequence([
      Animated.spring(pop, { toValue: 1.12, useNativeDriver: true, speed: 30, bounciness: 10 }),
      Animated.spring(pop, { toValue: 1, useNativeDriver: true, speed: 20 }),
    ]).start();
    setMonth({ y: today.getFullYear(), m: today.getMonth() });
    load();
  };

  const share = () => {
    void Share.share({
      message: `${streakWeeks} ${streakWeeks === 1 ? "semana seguida" : "semanas seguidas"} de treino e ${inMonth.length} ${
        inMonth.length === 1 ? "check-in" : "check-ins"
      } em ${MONTH_NAMES[month.m].toLowerCase()}.`,
    }).catch(() => undefined);
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }} showsVerticalScrollIndicator={false}>
        <View style={[styles.hero, { backgroundColor: color, paddingTop: insets.top + 8 }]}>
          <Ionicons name="barbell" size={170} color="rgba(255,255,255,0.12)" style={styles.heroArt} />
          <View style={styles.nav}>
            <TouchableOpacity onPress={() => router.back()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Voltar">
              <Ionicons name="chevron-back" size={26} color="#FFFFFF" />
            </TouchableOpacity>
            <Text style={styles.navTitle}>Minha atividade</Text>
            <TouchableOpacity onPress={share} hitSlop={12} accessibilityRole="button" accessibilityLabel="Compartilhar">
              <Ionicons name="share-outline" size={23} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <Animated.View style={[styles.streakRow, { transform: [{ scale: pop }] }]}>
            <Text style={styles.streakNumber}>{streakWeeks}</Text>
            <Ionicons name="flame-outline" size={44} color="#FFFFFF" style={{ marginTop: 6 }} />
          </Animated.View>
          <Text style={styles.streakLabel}>
            {streakWeeks === 1 ? "semana seguida de treino!" : "semanas seguidas de treino!"}
          </Text>

          <View style={styles.heroActions}>
          <Pressable
            onPress={registerToday}
            disabled={trainedToday}
            style={({ pressed }) => [styles.registerBtn, styles.registerPrimary, pressed && { opacity: 0.75, transform: [{ scale: 0.98 }] }]}
            accessibilityRole="button"
            accessibilityLabel="Registrar atividade de hoje"
          >
            <Ionicons name={trainedToday ? "checkmark-circle" : "add"} size={19} color={color} />
            <Text style={[styles.registerText, { color }]} numberOfLines={1}>{trainedToday ? "Registrado" : "Registrar"}</Text>
          </Pressable>
          <Pressable
            onPress={() => setSourceOpen(true)}
            style={({ pressed }) => [styles.registerBtn, pressed && { opacity: 0.75, transform: [{ scale: 0.98 }] }]}
            accessibilityRole="button"
            accessibilityLabel="Registrar treino com foto"
          >
            <Ionicons name="camera-outline" size={19} color="#FFFFFF" />
            <Text style={styles.registerText} numberOfLines={1}>Com foto</Text>
          </Pressable>
          </View>
        </View>

        <View style={styles.monthNav}>
          <TouchableOpacity onPress={() => changeMonth(-1)} hitSlop={14} accessibilityLabel="Mês anterior">
            <Ionicons name="chevron-back" size={24} color={theme.text} />
          </TouchableOpacity>
          <Text style={[styles.monthTitle, { color: theme.text }]}>
            {MONTH_NAMES[month.m]} de {month.y}
          </Text>
          <TouchableOpacity onPress={() => changeMonth(1)} hitSlop={14} disabled={isCurrentMonth} accessibilityLabel="Próximo mês">
            <Ionicons name="chevron-forward" size={24} color={isCurrentMonth ? theme.textSecondary : theme.text} />
          </TouchableOpacity>
        </View>

        <Animated.View style={{ opacity: fade }}>
          <View style={styles.stats}>
            {[
              { icon: "checkmark-done" as const, value: inMonth.length, unit: inMonth.length === 1 ? "treino" : "treinos", label: "no mês" },
              { icon: "flame" as const, value: streakWeeks, unit: streakWeeks === 1 ? "semana" : "semanas", label: "em sequência" },
            ].map((stat) => (
              <View key={stat.label} style={[styles.statCard, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
                <View style={[styles.statIcon, { backgroundColor: `${color}1F` }]}>
                  <Ionicons name={stat.icon} size={16} color={color} />
                </View>
                <Text style={[styles.statValue, { color: theme.text }]}>
                  {stat.value}
                  <Text style={[styles.statUnit, { color: theme.textSecondary }]}> {stat.unit}</Text>
                </Text>
                <Text style={[styles.statLabel, { color: theme.textSecondary }]}>{stat.label}</Text>
              </View>
            ))}
          </View>

          <View style={[styles.calendarCard, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>

          <View style={styles.weekHeader}>
            {WEEKDAY_LABELS.map((label) => (
              <Text key={label} style={[styles.weekHeaderText, { color: theme.textSecondary }]}>
                {label}
              </Text>
            ))}
          </View>

          <View style={styles.grid}>
            {weeks.map((week) => (
              <View
                key={week.days[0].key}
                style={[
                  styles.weekRow,
                  week.isCurrent && { backgroundColor: `${color}1F`, borderColor: `${color}66` },
                ]}
              >
                {week.days.map((d) => (
                  <DayDot key={d.key} day={d.day} trained={d.trained || photosByDay.has(d.key)} hasPhoto={photosByDay.has(d.key)} isToday={d.isToday} inMonth={d.inMonth} color={color} />
                ))}
              </View>
            ))}
          </View>

          </View>

          <WorkoutPhotoGrid
            photos={monthPhotos}
            monthLabel={`${MONTH_NAMES[month.m]} de ${month.y}`}
            color={color}
            onOpen={setViewing}
            onAdd={() => setSourceOpen(true)}
          />

          <Text style={[styles.historyTitle, { color: theme.text }]}>Histórico diário de atividades</Text>
          {historyKeys.length === 0 ? (
            <Text style={[styles.historyEmpty, { color: theme.textSecondary }]}>
              Nenhuma atividade neste mês. Conclua um treino ou toque em Registrar Atividade.
            </Text>
          ) : (
            historyKeys.map((key) => {
              const dayPhotos = photosByDay.get(key) ?? [];
              return (
                <View key={key} style={[styles.historyItem, { borderColor: theme.cardBorder, backgroundColor: theme.card }]}>
                  <View style={[styles.historyIcon, { backgroundColor: `${color}26` }]}>
                    <Ionicons name={dayPhotos.length ? "camera" : "checkmark"} size={16} color={color} />
                  </View>
                  <View style={styles.historyBody}>
                    <Text style={[styles.historyText, { color: theme.text }]} numberOfLines={2}>
                      {longDate(key)}
                    </Text>
                    {dayPhotos.length ? (
                      <View style={styles.historyTimeRow}>
                        <Ionicons name="time-outline" size={12} color={theme.textMuted} />
                        <Text style={[styles.historyMeta, { color: theme.textSecondary }]} numberOfLines={1}>
                          {dayPhotos
                            .map((p) => formatPhotoDate(p.takenAt).time)
                            .sort()
                            .join(", ")}
                        </Text>
                      </View>
                    ) : null}
                    {dayPhotos.find((p) => p.caption) ? (
                      <Text style={[styles.historyCaption, { color: theme.textSecondary }]} numberOfLines={2}>
                        {dayPhotos.find((p) => p.caption)?.caption}
                      </Text>
                    ) : null}
                  </View>
                  {dayPhotos.length ? (
                    <View style={styles.historyThumbs}>
                      {dayPhotos.slice(0, 2).map((p, i) => (
                        <TouchableOpacity
                          key={p.id}
                          onPress={() => setViewing(p)}
                          activeOpacity={0.75}
                          accessibilityLabel="Abrir foto"
                          style={i > 0 && styles.historyThumbOverlap}
                        >
                          <PhotoThumb uri={p.uri} compact style={[styles.historyThumb, { borderColor: theme.card }]} />
                        </TouchableOpacity>
                      ))}
                      {dayPhotos.length > 2 ? (
                        <View style={[styles.historyThumb, styles.historyThumbOverlap, styles.historyMore, { borderColor: theme.card, backgroundColor: theme.cardSecondary }]}>
                          <Text style={[styles.historyMoreText, { color: theme.text }]}>+{dayPhotos.length - 2}</Text>
                        </View>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              );
            })
          )}
        </Animated.View>
      </ScrollView>

      <PhotoSourceSheet visible={sourceOpen} color={color} onClose={() => setSourceOpen(false)} onPick={pickPhoto} />
      <PhotoConfirmModal uri={pendingUri} color={color} onCancel={() => setPendingUri(null)} onSave={savePhoto} />
      <PhotoViewer photo={viewing} color={color} onClose={() => setViewing(null)} onDelete={deletePhoto} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  hero: { paddingHorizontal: 22, paddingBottom: 28, overflow: "hidden", borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  heroArt: { position: "absolute", right: -24, bottom: -6, transform: [{ rotate: "-20deg" }] },
  nav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 22 },
  navTitle: { color: "#FFFFFF", fontSize: 18, fontWeight: "600" },
  streakRow: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" },
  streakNumber: { color: "#FFFFFF", fontSize: 64, fontWeight: "800", letterSpacing: -2, lineHeight: 70 },
  streakLabel: { color: "#FFFFFF", fontSize: 17, marginTop: 4, marginBottom: 18 },
  registerBtn: {
    flex: 1,
    height: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    borderWidth: 1.5,
    borderColor: "#FFFFFF",
    borderRadius: 999,
    paddingHorizontal: 12,
  },
  registerPrimary: { backgroundColor: "#FFFFFF" },
  heroActions: { flexDirection: "row", gap: 10 },
  photoBadge: {
    position: "absolute",
    top: -3,
    right: -3,
    width: 15,
    height: 15,
    borderRadius: 8,
    borderWidth: 1,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1,
  },
  historyBody: { flex: 1, minWidth: 0, gap: 3 },
  historyTimeRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  historyMeta: { fontSize: 12.5, fontVariant: ["tabular-nums"] },
  historyCaption: { fontSize: 13, lineHeight: 18 },
  historyThumbs: { flexDirection: "row", alignItems: "center" },
  historyThumb: { width: 44, height: 44, borderRadius: 22, borderWidth: 2 },
  historyThumbOverlap: { marginLeft: -12 },
  historyMore: { alignItems: "center", justifyContent: "center" },
  historyMoreText: { fontSize: 12, fontWeight: "800" },
  registerText: { color: "#FFFFFF", fontSize: 14.5, fontWeight: "700", flexShrink: 1 },
  monthNav: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 22,
    paddingTop: 22,
    paddingBottom: 18,
  },
  monthTitle: { fontSize: 18, fontWeight: "800" },
  stats: { flexDirection: "row", paddingHorizontal: 16, gap: 10, marginBottom: 12 },
  statCard: { flex: 1, borderWidth: 1, borderRadius: 18, padding: 14, gap: 4 },
  statIcon: { width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center", marginBottom: 6 },
  statValue: { fontSize: 24, fontWeight: "800", letterSpacing: -0.4 },
  statUnit: { fontSize: 13, fontWeight: "600" },
  statLabel: { fontSize: 12, fontWeight: "600" },
  calendarCard: { marginHorizontal: 16, borderWidth: 1, borderRadius: 22, paddingVertical: 14, paddingHorizontal: 6 },
  weekHeader: { flexDirection: "row", paddingHorizontal: 8, marginBottom: 8 },
  weekHeaderText: { flex: 1, textAlign: "center", fontSize: 12, fontWeight: "700" },
  grid: { paddingHorizontal: 4, gap: 6 },
  weekRow: { flexDirection: "row", justifyContent: "space-around", borderWidth: 1, borderColor: "transparent", borderRadius: 14, paddingVertical: 6 },
  dot: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  dotText: { fontSize: 13, fontWeight: "700" },
  historyTitle: { fontSize: 18, fontWeight: "800", paddingHorizontal: 22, marginTop: 26, marginBottom: 12 },
  historyEmpty: { paddingHorizontal: 22, fontSize: 14, lineHeight: 20 },
  historyItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginHorizontal: 16,
    marginBottom: 8,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  historyIcon: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  historyText: { fontSize: 15, fontWeight: "500" },
});
