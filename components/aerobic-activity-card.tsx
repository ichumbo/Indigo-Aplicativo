import React, { useMemo } from "react";
import { Share, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import {
  ActivityDay,
  ActivitySegment,
  activityToPlainText,
  durationLabel,
} from "@/services/aerobic-activity-format";

/**
 * "Minha atividade": prescrição aeróbia no mesmo visual da anotação dos personais
 * (fundo escuro, dia em laranja, blocos em verde-água, descanso e volta calma em roxo).
 * Fica escuro também no tema claro, para o aluno reconhecer o mesmo cartão sempre.
 */
const C = {
  bg: "#050506",
  border: "#1E1E22",
  text: "#F2F2F4",
  day: "#F5A524",
  dayBg: "#2A1D06",
  block: "#5FE3D3",
  blockBg: "#0E2E2B",
  rest: "#C084FC",
  calmBg: "#2A1438",
  muted: "#8C8C94",
};

function Segment({ s }: { s: ActivitySegment }) {
  switch (s.kind) {
    case "day":
      return <Text style={styles.day}>{s.text}</Text>;
    case "block":
      return <Text style={styles.block}> {s.text} </Text>;
    case "rest":
      return <Text style={styles.rest}>{s.text.replace(/^<|>$/g, "")}</Text>;
    case "calm":
      return <Text style={styles.calm}> {s.text} </Text>;
    case "speed":
      return <Text style={styles.speed}>{s.text}</Text>;
    default:
      return <Text>{s.text}</Text>;
  }
}

function dayAccessibilityText(day: ActivityDay): string {
  return `${day.lines.map((l) => l.map((s) => s.text).join("")).join(". ")}. Duração: ${durationLabel(day)}`;
}

export function AerobicActivityDayView({ day, onStart }: { day: ActivityDay; onStart?: () => void }) {
  return (
    <View style={styles.dayWrap}>
      <View accessible accessibilityLabel={dayAccessibilityText(day)}>
        {day.lines.map((line, i) => (
          <Text key={i} style={styles.line}>
            {line[0]?.kind === "rest" ? "<" : null}
            {line.map((s, j) => (
              <Segment key={j} s={s} />
            ))}
            {line[0]?.kind === "rest" ? ">" : null}
          </Text>
        ))}
        <Text style={[styles.line, styles.durationLine]}>
          <Text style={styles.block}> Duração </Text>
          <Text>: {durationLabel(day)}</Text>
        </Text>
      </View>
      {onStart ? (
        <TouchableOpacity
          style={styles.start}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
            onStart();
          }}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel={`Iniciar treino de ${day.dayOfWeek}`}
        >
          <Ionicons name="play" size={14} color={C.bg} />
          <Text style={styles.startText}>Iniciar {day.dayOfWeek}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export function AerobicActivityCard({
  days,
  title = "Minha atividade",
  onStartDay,
  shareable = true,
}: {
  days: ActivityDay[];
  title?: string;
  onStartDay?: (index: number) => void;
  shareable?: boolean;
}) {
  const plain = useMemo(() => activityToPlainText(days), [days]);
  if (!days.length) return null;
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>{title}</Text>
        {shareable ? (
          <TouchableOpacity
            onPress={() => void Share.share({ message: plain }).catch(() => undefined)}
            style={styles.share}
            accessibilityRole="button"
            accessibilityLabel="Compartilhar atividade em texto"
            hitSlop={8}
          >
            <Ionicons name="share-outline" size={16} color={C.muted} />
            <Text style={styles.shareText}>Enviar texto</Text>
          </TouchableOpacity>
        ) : null}
      </View>
      {days.map((d, i) => (
        <AerobicActivityDayView
          key={`${d.dayOfWeek}-${i}`}
          day={d}
          onStart={onStartDay ? () => onStartDay(i) : undefined}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: C.bg, borderRadius: 18, borderWidth: 1, borderColor: C.border, padding: 18, gap: 24 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { color: C.text, fontSize: 13, fontWeight: "800", letterSpacing: 1, textTransform: "uppercase" },
  share: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 4 },
  shareText: { color: C.muted, fontSize: 12, fontWeight: "700" },
  dayWrap: { gap: 2 },
  line: { fontSize: 16, lineHeight: 25, color: C.text },
  durationLine: { marginTop: 14 },
  day: { color: C.day, fontWeight: "700", textDecorationLine: "underline", backgroundColor: C.dayBg },
  block: { color: C.block, backgroundColor: C.blockBg },
  rest: { color: C.rest },
  calm: { color: C.rest, backgroundColor: C.calmBg },
  speed: { textDecorationLine: "underline" },
  start: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: C.block,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginTop: 12,
  },
  startText: { color: C.bg, fontSize: 13, fontWeight: "800" },
});
