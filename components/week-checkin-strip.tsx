import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useEffect, useRef } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";

export type StripDay = { dateKey: string; dayNumber: number; displayLabel: string; isToday: boolean; date: Date };

type Props = {
  days: StripDay[];
  isChecked: (dateKey: string) => boolean;
  confirmedToday: boolean;
  canConfirm: boolean;
  onConfirm: () => void;
  onDayPress: (day: StripDay) => void;
  onOpen?: () => void;
  color: string;
  theme: { card: string; cardBorder: string; text: string; textSecondary: string };
};

/** Bolinha do dia. Quando o dia vira "treinado", enche de cor com um pulo. */
function DayCircle({
  day,
  checked,
  color,
  theme,
  onPress,
}: {
  day: StripDay;
  checked: boolean;
  color: string;
  theme: Props["theme"];
  onPress: () => void;
}) {
  const fill = useRef(new Animated.Value(checked ? 1 : 0)).current;
  const scale = useRef(new Animated.Value(1)).current;
  const wasChecked = useRef(checked);

  useEffect(() => {
    if (checked && !wasChecked.current) {
      Animated.parallel([
        Animated.timing(fill, { toValue: 1, duration: 260, useNativeDriver: true }),
        Animated.sequence([
          Animated.spring(scale, { toValue: 1.18, useNativeDriver: true, speed: 28, bounciness: 12 }),
          Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 18, bounciness: 8 }),
        ]),
      ]).start();
    } else if (checked) {
      fill.setValue(1);
    } else {
      fill.setValue(0);
    }
    wasChecked.current = checked;
  }, [checked, fill, scale]);

  const isPast = !day.isToday && day.date < new Date(new Date().setHours(0, 0, 0, 0));

  return (
    <Pressable
      onPress={onPress}
      style={styles.dayCol}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={`${day.displayLabel}, dia ${day.dayNumber}${checked ? ", treino feito" : ""}`}
    >
      <Text
        style={[
          styles.dayLabel,
          { color: day.isToday ? theme.text : theme.textSecondary },
          day.isToday && { fontWeight: "800" },
        ]}
      >
        {day.displayLabel}
      </Text>
      <Animated.View
        style={[
          styles.circle,
          { backgroundColor: theme.cardBorder, transform: [{ scale }] },
          day.isToday && !checked && { borderWidth: 2, borderColor: theme.textSecondary },
        ]}
      >
        <Animated.View style={[StyleSheet.absoluteFill, styles.circleFill, { backgroundColor: color, opacity: fill }]} />
        {checked ? (
          <Ionicons name="checkmark" size={18} color="#FFFFFF" />
        ) : (
          <Text style={[styles.dayNumber, { color: isPast ? theme.textSecondary : theme.text }]}>{day.dayNumber}</Text>
        )}
      </Animated.View>
    </Pressable>
  );
}

export function WeekCheckinStrip({ days, isChecked, confirmedToday, canConfirm, onConfirm, onDayPress, onOpen, color, theme }: Props) {
  const weekCount = days.filter((d) => isChecked(d.dateKey)).length;
  const countScale = useRef(new Animated.Value(1)).current;
  const prevCount = useRef(weekCount);
  const btnScale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (weekCount > prevCount.current) {
      Animated.sequence([
        Animated.spring(countScale, { toValue: 1.3, useNativeDriver: true, speed: 30, bounciness: 12 }),
        Animated.spring(countScale, { toValue: 1, useNativeDriver: true, speed: 18 }),
      ]).start();
    }
    prevCount.current = weekCount;
  }, [weekCount, countScale]);

  const confirm = () => {
    if (confirmedToday) return;
    if (canConfirm) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    onConfirm();
  };

  return (
    <View style={styles.wrap}>
      <Pressable
        style={styles.header}
        onPress={onOpen}
        disabled={!onOpen}
        accessibilityRole="button"
        accessibilityLabel="Abrir minha atividade"
      >
        <View style={styles.titleRow}>
          <Text style={[styles.title, { color: theme.text }]}>Sua semana</Text>
          {onOpen ? <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} /> : null}
        </View>
        <Animated.View style={[styles.counter, { transform: [{ scale: countScale }] }]}>
          <Ionicons name="flame" size={22} color={weekCount > 0 ? color : theme.textSecondary} />
          <Text style={[styles.counterText, { color: weekCount > 0 ? theme.text : theme.textSecondary }]}>{weekCount}</Text>
        </Animated.View>
      </Pressable>

      <View style={[styles.strip, { borderColor: theme.cardBorder }]}>
        {days.map((day) => (
          <DayCircle
            key={day.dateKey}
            day={day}
            checked={isChecked(day.dateKey)}
            color={color}
            theme={theme}
            onPress={() => (day.isToday && !confirmedToday ? confirm() : onDayPress(day))}
          />
        ))}
      </View>

      <View style={styles.confirmRow}>
        <Text style={[styles.confirmText, { color: confirmedToday ? theme.text : theme.textSecondary }]} numberOfLines={1}>
          {confirmedToday ? "Treino de hoje confirmado" : "Treinou hoje?"}
        </Text>
        {confirmedToday ? (
          <Ionicons name="checkmark-circle" size={22} color={color} />
        ) : (
          <Pressable
            onPress={confirm}
            onPressIn={() => Animated.spring(btnScale, { toValue: 0.95, useNativeDriver: true, speed: 40 }).start()}
            onPressOut={() => Animated.spring(btnScale, { toValue: 1, useNativeDriver: true, speed: 30 }).start()}
            accessibilityRole="button"
            accessibilityLabel="Confirmar treino de hoje"
          >
            <Animated.View style={[styles.confirmBtn, { backgroundColor: color, transform: [{ scale: btnScale }] }]}>
              <Ionicons name="checkmark" size={16} color="#FFFFFF" />
              <Text style={styles.confirmBtnText}>Confirmar</Text>
            </Animated.View>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 14 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  title: { fontSize: 18, fontWeight: "700" },
  counter: { flexDirection: "row", alignItems: "center", gap: 4 },
  counterText: { fontSize: 22, fontWeight: "800" },
  strip: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderWidth: 1.5,
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 8,
  },
  dayCol: { flex: 1, alignItems: "center", gap: 10 },
  dayLabel: { fontSize: 13, fontWeight: "600" },
  circle: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  circleFill: { borderRadius: 18 },
  dayNumber: { fontSize: 14, fontWeight: "700" },
  confirmRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingHorizontal: 2 },
  confirmText: { flex: 1, fontSize: 15, fontWeight: "600" },
  confirmBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 16,
    borderRadius: 999,
  },
  confirmBtnText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
});
