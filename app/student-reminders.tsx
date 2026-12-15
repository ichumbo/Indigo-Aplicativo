import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { HomeReveal, PressScale } from "@/components/home-motion";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useCurrentSession } from "@/hooks/use-current-session";
import { reminderContextFromDashboard } from "@/hooks/use-student-reminders";
import { useTrainerBranding } from "@/hooks/use-trainer-branding";
import {
  DEFAULT_REMINDER_PREFS,
  ReminderContext,
  ReminderPrefs,
  applyReminders,
  ensureReminderPermission,
  loadReminderPrefs,
  openNotificationSettings,
  remindersSupported,
  saveReminderPrefs,
  sendTestReminder,
} from "@/services/reminders-service";
import { getStudentHomeDashboard } from "@/services/student-home-store";
import {
  ClockTime,
  assessmentReminderDate,
  computeWaterTimes,
  formatClock,
  planWeekdays,
  shiftTime,
} from "@/services/weekly-summary-service";

type Kind = keyof ReminderPrefs;
const WEEKDAY_SHORT = ["", "Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export default function StudentRemindersScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useAppTheme();
  const { primaryColor } = useTrainerBranding();
  const color = primaryColor || theme.primary;
  const { session } = useCurrentSession();
  const studentId = session?.user.id;

  const [prefs, setPrefs] = useState<ReminderPrefs>(DEFAULT_REMINDER_PREFS);
  const [ctx, setCtx] = useState<ReminderContext>({});
  const [denied, setDenied] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!studentId) return;
    let alive = true;
    (async () => {
      const [{ prefs: stored }, dash] = await Promise.all([
        loadReminderPrefs(studentId),
        getStudentHomeDashboard(studentId).catch(() => null),
      ]);
      if (!alive) return;
      setPrefs(stored);
      setCtx(reminderContextFromDashboard(dash));
    })();
    return () => {
      alive = false;
    };
  }, [studentId]);

  const persist = useCallback(
    (next: ReminderPrefs) => {
      setPrefs(next);
      if (!studentId) return;
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        void saveReminderPrefs(studentId, next).then(() => applyReminders(next, ctx));
      }, 400);
    },
    [ctx, studentId]
  );

  const toggle = async (kind: Kind, value: boolean) => {
    if (value && remindersSupported) {
      const result = await ensureReminderPermission();
      if (result === "denied") {
        setDenied(true);
        Alert.alert(
          "Notificações bloqueadas",
          "Para receber lembretes, permita notificações do app nos Ajustes do celular.",
          [
            { text: "Agora não", style: "cancel" },
            { text: "Abrir Ajustes", onPress: openNotificationSettings },
          ]
        );
        return;
      }
      setDenied(false);
    }
    persist({ ...prefs, [kind]: { ...prefs[kind], enabled: value } });
  };

  const testReminder = async () => {
    if (!remindersSupported) {
      Alert.alert("Só no celular", "Lembretes funcionam no app instalado no celular.");
      return;
    }
    const permission = await ensureReminderPermission();
    if (permission !== "granted") {
      setDenied(true);
      return;
    }
    const ok = await sendTestReminder();
    Alert.alert(ok ? "Lembrete enviado" : "Não deu certo", ok ? "Ele aparece em alguns segundos." : "Tente de novo em instantes.");
  };

  const planDays = planWeekdays(ctx.planDays ?? []);
  const waterTimes = computeWaterTimes(prefs.water.start, prefs.water.end, prefs.water.intervalHours);
  const assessmentWhen = assessmentReminderDate(ctx.nextAssessmentAt, prefs.assessment.time, new Date());

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }} showsVerticalScrollIndicator={false}>
        <View style={[styles.hero, { backgroundColor: color, paddingTop: insets.top + 8 }]}>
          <View style={styles.nav}>
            <TouchableOpacity onPress={() => router.back()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Voltar">
              <Ionicons name="chevron-back" size={26} color="#FFFFFF" />
            </TouchableOpacity>
            <Text style={styles.navTitle}>Lembretes</Text>
            <View style={{ width: 26 }} />
          </View>
          <Text style={styles.heroTitle}>Lembretes no horário certo</Text>
          <Text style={styles.heroText}>Treino, água e avaliação. Tudo fica no seu celular, sem depender de internet.</Text>
        </View>

        <View style={styles.body}>
          {!remindersSupported ? (
            <Notice color={color} icon="phone-portrait-outline" text="Lembretes só funcionam no app instalado no celular. Aqui você pode deixar tudo configurado." />
          ) : null}
          {denied ? (
            <Notice
              color={color}
              icon="notifications-off-outline"
              text="As notificações estão bloqueadas para este app."
              action="Abrir Ajustes"
              onAction={openNotificationSettings}
            />
          ) : null}

          <HomeReveal index={0}>
            <ReminderCard
              icon="barbell-outline"
              title="Treino do dia"
              detail={planDays.length ? `Nos dias do seu plano: ${planDays.map((d) => WEEKDAY_SHORT[d]).join(", ")}` : "Todos os dias"}
              color={color}
              enabled={prefs.workout.enabled}
              onToggle={(v) => toggle("workout", v)}
            >
              <TimeRow label="Horário" time={prefs.workout.time} color={color} onChange={(t) => persist({ ...prefs, workout: { ...prefs.workout, time: t } })} />
            </ReminderCard>
          </HomeReveal>

          <HomeReveal index={1}>
            <ReminderCard
              icon="water-outline"
              title="Beber água"
              detail={waterTimes.length ? `${waterTimes.length} lembretes por dia` : "Ajuste início e fim"}
              color={color}
              enabled={prefs.water.enabled}
              onToggle={(v) => toggle("water", v)}
            >
              <TimeRow label="Começa" time={prefs.water.start} color={color} onChange={(t) => persist({ ...prefs, water: { ...prefs.water, start: t } })} />
              <TimeRow label="Termina" time={prefs.water.end} color={color} onChange={(t) => persist({ ...prefs, water: { ...prefs.water, end: t } })} />
              <View style={styles.row}>
                <Text style={[styles.rowLabel, { color: theme.textSecondary }]}>A cada</Text>
                <View style={styles.pills}>
                  {[1, 2, 3, 4].map((h) => {
                    const active = prefs.water.intervalHours === h;
                    return (
                      <Pressable
                        key={h}
                        onPress={() => persist({ ...prefs, water: { ...prefs.water, intervalHours: h } })}
                        style={[styles.pill, { borderColor: active ? color : theme.cardBorder, backgroundColor: active ? color : "#0E0E0E" }]}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        accessibilityLabel={`A cada ${h} horas`}
                      >
                        <Text style={[styles.pillText, { color: active ? "#FFFFFF" : theme.text }]}>{h}h</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
              {waterTimes.length ? (
                <Text style={[styles.hint, { color: theme.textMuted }]} numberOfLines={2}>
                  {waterTimes.map(formatClock).join(" · ")}
                </Text>
              ) : null}
            </ReminderCard>
          </HomeReveal>

          <HomeReveal index={2}>
            <ReminderCard
              icon="clipboard-outline"
              title="Avaliação chegando"
              detail={
                assessmentWhen
                  ? `Aviso em ${assessmentWhen.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}, 1 dia antes`
                  : "Sem avaliação marcada. Avisamos quando houver."
              }
              color={color}
              enabled={prefs.assessment.enabled}
              onToggle={(v) => toggle("assessment", v)}
            >
              <TimeRow label="Horário" time={prefs.assessment.time} color={color} onChange={(t) => persist({ ...prefs, assessment: { ...prefs.assessment, time: t } })} />
            </ReminderCard>
          </HomeReveal>

          <HomeReveal index={3}>
            <PressScale style={[styles.testBtn, { borderColor: theme.cardBorder, backgroundColor: theme.card }]} onPress={testReminder} accessibilityLabel="Testar lembrete">
              <Ionicons name="notifications-outline" size={18} color={color} />
              <Text style={[styles.testText, { color: theme.text }]}>Testar lembrete</Text>
            </PressScale>
          </HomeReveal>
        </View>
      </ScrollView>
    </View>
  );
}

function ReminderCard({
  icon,
  title,
  detail,
  color,
  enabled,
  onToggle,
  children,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  detail: string;
  color: string;
  enabled: boolean;
  onToggle: (v: boolean) => void;
  children: React.ReactNode;
}) {
  const { theme } = useAppTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
      <View style={styles.cardHead}>
        <View style={[styles.iconBox, { backgroundColor: `${color}1F` }]}>
          <Ionicons name={icon} size={18} color={color} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.cardTitle, { color: theme.text }]}>{title}</Text>
          <Text style={[styles.cardDetail, { color: theme.textSecondary }]}>{detail}</Text>
        </View>
        <Switch
          value={enabled}
          onValueChange={onToggle}
          trackColor={{ true: color, false: theme.cardBorder }}
          thumbColor="#FFFFFF"
          {...({ activeThumbColor: "#FFFFFF" } as object)}
          accessibilityLabel={`${title}: ${enabled ? "ligado" : "desligado"}`}
        />
      </View>
      {enabled ? <View style={styles.inner}>{children}</View> : null}
    </View>
  );
}

function TimeRow({ label, time, color, onChange }: { label: string; time: ClockTime; color: string; onChange: (t: ClockTime) => void }) {
  const { theme } = useAppTheme();
  return (
    <View style={styles.row}>
      <Text style={[styles.rowLabel, { color: theme.textSecondary }]}>{label}</Text>
      <View style={styles.stepper}>
        <Pressable onPress={() => onChange(shiftTime(time, -15))} style={[styles.stepBtn, { borderColor: theme.cardBorder }]} hitSlop={6} accessibilityLabel={`${label}: menos 15 minutos`}>
          <Ionicons name="remove" size={16} color={color} />
        </Pressable>
        <Text style={[styles.time, { color: theme.text }]}>{formatClock(time)}</Text>
        <Pressable onPress={() => onChange(shiftTime(time, 15))} style={[styles.stepBtn, { borderColor: theme.cardBorder }]} hitSlop={6} accessibilityLabel={`${label}: mais 15 minutos`}>
          <Ionicons name="add" size={16} color={color} />
        </Pressable>
      </View>
    </View>
  );
}

function Notice({ icon, text, color, action, onAction }: { icon: keyof typeof Ionicons.glyphMap; text: string; color: string; action?: string; onAction?: () => void }) {
  const { theme } = useAppTheme();
  return (
    <View style={[styles.notice, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
      <Ionicons name={icon} size={18} color={color} />
      <Text style={[styles.noticeText, { color: theme.textSecondary }]}>{text}</Text>
      {action ? (
        <TouchableOpacity onPress={onAction} accessibilityRole="button">
          <Text style={[styles.noticeAction, { color }]}>{action}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  hero: { paddingHorizontal: 20, paddingBottom: 26, borderBottomLeftRadius: 22, borderBottomRightRadius: 22 },
  nav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 18 },
  navTitle: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
  heroTitle: { color: "#FFFFFF", fontSize: 26, fontWeight: "900", letterSpacing: -0.4 },
  heroText: { color: "rgba(255,255,255,0.85)", fontSize: 14, lineHeight: 20, marginTop: 6 },
  body: { paddingHorizontal: 16, paddingTop: 16, gap: 12 },
  card: { borderWidth: 1, borderRadius: 20, padding: 16 },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  iconBox: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  cardTitle: { fontSize: 15, fontWeight: "800" },
  cardDetail: { fontSize: 12.5, marginTop: 2, lineHeight: 17 },
  inner: { marginTop: 14, backgroundColor: "#0E0E0E", borderRadius: 14, padding: 12, gap: 10 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  rowLabel: { fontSize: 13, fontWeight: "700" },
  stepper: { flexDirection: "row", alignItems: "center", gap: 10 },
  stepBtn: { width: 34, height: 34, borderRadius: 999, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  time: { fontSize: 17, fontWeight: "800", minWidth: 54, textAlign: "center", fontVariant: ["tabular-nums"] },
  pills: { flexDirection: "row", gap: 6 },
  pill: { minWidth: 40, height: 32, paddingHorizontal: 10, borderRadius: 999, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  pillText: { fontSize: 13, fontWeight: "800" },
  hint: { fontSize: 12, lineHeight: 17 },
  testBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, height: 50, borderRadius: 999, borderWidth: 1, marginTop: 4 },
  testText: { fontSize: 14, fontWeight: "800" },
  notice: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderRadius: 18, padding: 14 },
  noticeText: { flex: 1, fontSize: 13, lineHeight: 18 },
  noticeAction: { fontSize: 13, fontWeight: "800" },
});
