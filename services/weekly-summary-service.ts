/**
 * Lógica pura (sem React Native) do resumo semanal do aluno e dos
 * cálculos de horário dos lembretes locais. Testável em node:test.
 *
 * Regra de exibição do card "Resumo da semana" (decisão documentada):
 * - Domingo (dia todo) ou segunda até 12h: sempre aparece (fechamento da semana).
 * - Nos outros dias: aparece só se houve ao menos 1 treino na semana anterior.
 * Semana resumida: no domingo, a semana corrente (seg–dom, quase fechada);
 * nos demais dias, a última semana completa (seg–dom anterior).
 */

export type DayKey = string; // YYYY-MM-DD

export type WeightEntry = { date: string; weight: number };
export type HydrationDay = { consumedMl: number; targetMl?: number };

export type WeeklySummary = {
  weekStart: DayKey;
  weekEnd: DayKey;
  label: string;
  trainingsDone: number;
  trainingsGoal: number;
  waterAvgMl: number | null;
  waterGoalMl: number;
  waterDaysLogged: number;
  weightStart: number | null;
  weightEnd: number | null;
  weightDelta: number | null;
  trainerNote: string | null;
  hasData: boolean;
};

export function toDayKey(d: Date): DayKey {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function mondayOf(d: Date): Date {
  const dow = d.getDay();
  const diff = dow === 0 ? 6 : dow - 1;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - diff);
}

/** Semana a resumir: corrente no domingo; senão a anterior. */
export function summaryWeekRange(now: Date): { start: Date; end: Date } {
  const thisMonday = mondayOf(now);
  const start =
    now.getDay() === 0
      ? thisMonday
      : new Date(thisMonday.getFullYear(), thisMonday.getMonth(), thisMonday.getDate() - 7);
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
  return { start, end };
}

export function weekDayKeys(start: Date): DayKey[] {
  return Array.from({ length: 7 }, (_, i) => toDayKey(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)));
}

export function countTrainingsInWeek(trainedKeys: string[], start: Date): number {
  const days = new Set(weekDayKeys(start));
  return new Set(trainedKeys.map((k) => k.split("T")[0]).filter((k) => days.has(k))).size;
}

export function shouldShowWeeklySummary(now: Date, trainedKeys: string[]): boolean {
  const dow = now.getDay();
  if (dow === 0) return true;
  if (dow === 1 && now.getHours() < 12) return true;
  const thisMonday = mondayOf(now);
  const prevMonday = new Date(thisMonday.getFullYear(), thisMonday.getMonth(), thisMonday.getDate() - 7);
  return countTrainingsInWeek(trainedKeys, prevMonday) >= 1;
}

/** Aceita "YYYY-MM-DD", ISO ou "DD/MM" (assume o ano de referência). */
export function parseWeightDate(raw: string, refYear: number): Date | null {
  if (!raw) return null;
  const s = raw.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (iso) return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
  const br = /^(\d{2})\/(\d{2})(?:\/(\d{4}))?$/.exec(s);
  if (br) return new Date(br[3] ? Number(br[3]) : refYear, Number(br[2]) - 1, Number(br[1]));
  return null;
}

export function buildWeeklySummary(input: {
  now: Date;
  trainedKeys: string[];
  trainingsGoal: number;
  hydrationByDay: Record<string, HydrationDay | undefined>;
  waterGoalMl: number;
  weights: WeightEntry[];
  trainerNote?: string | null;
}): WeeklySummary {
  const { start, end } = summaryWeekRange(input.now);
  const keys = weekDayKeys(start);
  const trainingsDone = countTrainingsInWeek(input.trainedKeys, start);

  const waterDays = keys
    .map((k) => input.hydrationByDay[k])
    .filter((d): d is HydrationDay => Boolean(d) && (d as HydrationDay).consumedMl > 0);
  const waterAvgMl = waterDays.length
    ? Math.round(waterDays.reduce((sum, d) => sum + d.consumedMl, 0) / waterDays.length)
    : null;

  const startMs = start.getTime();
  const endMs = new Date(end.getFullYear(), end.getMonth(), end.getDate(), 23, 59, 59).getTime();
  const inWeek = input.weights
    .map((w) => ({ w: w.weight, d: parseWeightDate(w.date, end.getFullYear()) }))
    .filter((x): x is { w: number; d: Date } => Boolean(x.d) && Number.isFinite(x.w) && x.d!.getTime() >= startMs && x.d!.getTime() <= endMs)
    .sort((a, b) => a.d.getTime() - b.d.getTime());
  const weightStart = inWeek.length ? inWeek[0].w : null;
  const weightEnd = inWeek.length ? inWeek[inWeek.length - 1].w : null;
  const weightDelta =
    inWeek.length >= 2 && weightStart !== null && weightEnd !== null
      ? Math.round((weightEnd - weightStart) * 10) / 10
      : null;

  const note = input.trainerNote?.trim() || null;
  const fmt = (d: Date) => `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;

  return {
    weekStart: toDayKey(start),
    weekEnd: toDayKey(end),
    label: `${fmt(start)} a ${fmt(end)}`,
    trainingsDone,
    trainingsGoal: Math.max(0, input.trainingsGoal || 0),
    waterAvgMl,
    waterGoalMl: input.waterGoalMl,
    waterDaysLogged: waterDays.length,
    weightStart,
    weightEnd,
    weightDelta,
    trainerNote: note,
    hasData: trainingsDone > 0 || waterAvgMl !== null || weightEnd !== null,
  };
}

/* ---------------- Lembretes: cálculos puros ---------------- */

export type ClockTime = { hour: number; minute: number };

export function clampMinutes(total: number): number {
  return ((Math.round(total) % 1440) + 1440) % 1440;
}

export function shiftTime(t: ClockTime, deltaMin: number): ClockTime {
  const m = clampMinutes(t.hour * 60 + t.minute + deltaMin);
  return { hour: Math.floor(m / 60), minute: m % 60 };
}

export function formatClock(t: ClockTime): string {
  return `${String(t.hour).padStart(2, "0")}:${String(t.minute).padStart(2, "0")}`;
}

/** Horários de água entre início e fim (inclusive) a cada X horas. */
export function computeWaterTimes(start: ClockTime, end: ClockTime, intervalHours: number): ClockTime[] {
  const step = Math.round(Math.max(0.5, intervalHours) * 60);
  const s = start.hour * 60 + start.minute;
  const e = end.hour * 60 + end.minute;
  if (e < s) return [];
  const out: ClockTime[] = [];
  for (let m = s; m <= e && out.length < 48; m += step) {
    out.push({ hour: Math.floor(m / 60), minute: m % 60 });
  }
  return out;
}

const WEEKDAY_ALIASES: Record<string, number> = {
  domingo: 1, dom: 1,
  segunda: 2, seg: 2,
  terca: 3, ter: 3,
  quarta: 4, qua: 4,
  quinta: 5, qui: 5,
  sexta: 6, sex: 6,
  sabado: 7, sab: 7,
};

/** Converte os dias do plano ("Segunda", "Terça"...) para weekday do expo (1=dom..7=sáb). Vazio = todos os dias. */
export function planWeekdays(days: string[]): number[] {
  const set = new Set<number>();
  for (const raw of days) {
    const key = raw
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/-feira/, "")
      .trim();
    const n = WEEKDAY_ALIASES[key] ?? WEEKDAY_ALIASES[key.slice(0, 3)];
    if (n) set.add(n);
  }
  return Array.from(set).sort((a, b) => a - b);
}

/** Data do lembrete de avaliação: 1 dia antes, no horário dado. null se inválida ou já passou. */
export function assessmentReminderDate(nextAssessmentAt: string | undefined | null, time: ClockTime, now: Date): Date | null {
  if (!nextAssessmentAt) return null;
  const day = parseWeightDate(nextAssessmentAt, now.getFullYear());
  const base = day ?? new Date(nextAssessmentAt);
  if (Number.isNaN(base.getTime())) return null;
  const when = new Date(base.getFullYear(), base.getMonth(), base.getDate() - 1, time.hour, time.minute, 0, 0);
  return when.getTime() > now.getTime() ? when : null;
}
