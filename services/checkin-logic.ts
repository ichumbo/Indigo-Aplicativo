// Check-in semanal do aluno: lógica pura (sem React Native) para testes em node.
// Semana de referência: o check-in de domingo e de segunda fecham a MESMA semana
// (a que termina no domingo). Por isso a chave usa a data de ontem (date - 1 dia) em ISO.

export type CheckinPain = { has: boolean; location?: string; intensity?: number };

export type WeeklyCheckin = {
  id: string;
  studentId: string;
  weekKey: string; // "2026-W50"
  createdAt: string;
  updatedAt: string;
  sleep: number; // 1–5
  energy: number; // 1–5
  stress: number; // 1–5 (maior = pior)
  pain: CheckinPain;
  diet: number; // 1–5
  training: number; // 1–5
  weightKg?: number;
  comment?: string;
};

export type CheckinInput = Omit<WeeklyCheckin, "id" | "studentId" | "weekKey" | "createdAt" | "updatedAt">;

export type Trend = "up" | "down" | "same" | "none";
export type TrendMetric = "sleep" | "energy" | "stress" | "pain" | "diet" | "training" | "weight";

export type CheckinAlert = { metric: TrendMetric; message: string };

export type CheckinComparison = {
  latest: WeeklyCheckin;
  previous?: WeeklyCheckin;
  trends: Record<TrendMetric, Trend>;
  alerts: CheckinAlert[];
};

const pad = (n: number) => String(n).padStart(2, "0");
const clamp = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

/** Semana ISO 8601 ("AAAA-Www") da data local. */
export function isoWeekKey(date: Date): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${pad(week)}`;
}

/** Semana a que o check-in feito em `date` se refere (domingo e segunda → semana que terminou/termina no domingo). */
export function checkinWeekKey(date = new Date()): string {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1);
  return isoWeekKey(d);
}

/** Segunda-feira (data local) da semana ISO "AAAA-Www". */
export function weekKeyStart(weekKey: string): Date {
  const [y, w] = weekKey.split("-W").map(Number);
  const jan4 = new Date(y, 0, 4);
  const monday = new Date(y, 0, 4 - ((jan4.getDay() || 7) - 1));
  monday.setDate(monday.getDate() + (w - 1) * 7);
  return monday;
}

export function previousWeekKey(weekKey: string): string {
  const monday = weekKeyStart(weekKey);
  monday.setDate(monday.getDate() - 7);
  return isoWeekKey(monday);
}

/** Lembrete aparece no domingo e na segunda enquanto a semana não foi respondida. */
export function shouldPromptCheckin(today: Date, answeredWeekKeys: string[]): boolean {
  const dow = today.getDay();
  if (dow !== 0 && dow !== 1) return false;
  return !answeredWeekKeys.includes(checkinWeekKey(today));
}

export function normalizeCheckinInput(input: Partial<CheckinInput>): CheckinInput {
  const hasPain = Boolean(input.pain?.has);
  const weight = Number(String(input.weightKg ?? "").replace(",", "."));
  const comment = typeof input.comment === "string" ? input.comment.trim().slice(0, 500) : "";
  return {
    sleep: clamp(input.sleep, 1, 5, 3),
    energy: clamp(input.energy, 1, 5, 3),
    stress: clamp(input.stress, 1, 5, 3),
    pain: hasPain
      ? { has: true, location: (input.pain?.location || "").trim().slice(0, 60), intensity: clamp(input.pain?.intensity, 0, 10, 0) }
      : { has: false },
    diet: clamp(input.diet, 1, 5, 3),
    training: clamp(input.training, 1, 5, 3),
    weightKg: Number.isFinite(weight) && weight >= 25 && weight <= 350 ? Math.round(weight * 10) / 10 : undefined,
    comment: comment || undefined,
  };
}

/** Insere ou substitui o check-in da semana (1 por semana ISO). Lista ordenada por semana (antiga → recente). */
export function upsertWeeklyCheckin(
  list: WeeklyCheckin[],
  studentId: string,
  input: Partial<CheckinInput>,
  now = new Date(),
  weekKey = checkinWeekKey(now)
): WeeklyCheckin[] {
  const data = normalizeCheckinInput(input);
  const iso = now.toISOString();
  const existing = list.find((c) => c.weekKey === weekKey);
  const next: WeeklyCheckin = existing
    ? { ...existing, ...data, updatedAt: iso }
    : { id: `chk_${studentId}_${weekKey}`, studentId, weekKey, createdAt: iso, updatedAt: iso, ...data };
  return [...list.filter((c) => c.weekKey !== weekKey), next].sort((a, b) => a.weekKey.localeCompare(b.weekKey));
}

function trend(curr?: number, prev?: number): Trend {
  if (curr === undefined || prev === undefined) return "none";
  if (curr > prev) return "up";
  if (curr < prev) return "down";
  return "same";
}

const painLevel = (c?: WeeklyCheckin) => (c ? (c.pain?.has ? c.pain.intensity ?? 0 : -1) : undefined);

/** Compara o último check-in com o da semana anterior e gera alertas de piora. */
export function compareCheckins(latest: WeeklyCheckin, previous?: WeeklyCheckin): CheckinComparison {
  const trends: Record<TrendMetric, Trend> = {
    sleep: trend(latest.sleep, previous?.sleep),
    energy: trend(latest.energy, previous?.energy),
    stress: trend(latest.stress, previous?.stress),
    pain: trend(painLevel(latest), painLevel(previous)),
    diet: trend(latest.diet, previous?.diet),
    training: trend(latest.training, previous?.training),
    weight: trend(latest.weightKg, previous?.weightKg),
  };
  const alerts: CheckinAlert[] = [];
  if (previous) {
    if (previous.sleep - latest.sleep >= 2) alerts.push({ metric: "sleep", message: `Sono caiu de ${previous.sleep} para ${latest.sleep}` });
    if (previous.energy - latest.energy >= 2) alerts.push({ metric: "energy", message: `Energia caiu de ${previous.energy} para ${latest.energy}` });
    if (latest.stress - previous.stress >= 2) alerts.push({ metric: "stress", message: `Estresse subiu de ${previous.stress} para ${latest.stress}` });
  }
  if (latest.pain?.has) {
    const where = latest.pain.location ? ` (${latest.pain.location})` : "";
    const now = latest.pain.intensity ?? 0;
    if (!previous?.pain?.has) alerts.push({ metric: "pain", message: `Dor nova${where}: ${now}/10` });
    else if (now > (previous.pain.intensity ?? 0)) alerts.push({ metric: "pain", message: `Dor aumentou${where}: ${previous.pain.intensity ?? 0} → ${now}/10` });
  }
  if (latest.diet < 3) alerts.push({ metric: "diet", message: `Aderência à dieta baixa (${latest.diet}/5)` });
  if (latest.training < 3) alerts.push({ metric: "training", message: `Aderência ao treino baixa (${latest.training}/5)` });
  return { latest, previous, trends, alerts };
}

/** Último check-in do aluno comparado com a semana imediatamente anterior (se existir). */
export function summarizeStudentCheckins(list: WeeklyCheckin[]): CheckinComparison | null {
  if (!list.length) return null;
  const sorted = [...list].sort((a, b) => a.weekKey.localeCompare(b.weekKey));
  const latest = sorted[sorted.length - 1];
  const prevKey = previousWeekKey(latest.weekKey);
  return compareCheckins(latest, sorted.find((c) => c.weekKey === prevKey));
}

/** Check-ins cuja semana pertence ao mês (regra ISO: mês da quinta-feira da semana). month 0–11. */
export function checkinsInMonth(list: WeeklyCheckin[], year: number, month: number): WeeklyCheckin[] {
  return list
    .filter((c) => {
      const d = weekKeyStart(c.weekKey);
      d.setDate(d.getDate() + 3);
      return d.getFullYear() === year && d.getMonth() === month;
    })
    .sort((a, b) => a.weekKey.localeCompare(b.weekKey));
}

/** Rótulo curto da semana: "7–13 dez". */
export function weekRangeLabel(weekKey: string): string {
  const months = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  const start = weekKeyStart(weekKey);
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
  return start.getMonth() === end.getMonth()
    ? `${start.getDate()}–${end.getDate()} ${months[end.getMonth()]}`
    : `${start.getDate()} ${months[start.getMonth()]}–${end.getDate()} ${months[end.getMonth()]}`;
}
