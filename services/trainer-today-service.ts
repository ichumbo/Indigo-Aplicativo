/**
 * Painel do dia do personal.
 * A classificação é pura (sem AsyncStorage) para ser testada isoladamente;
 * o carregamento junta os stores existentes por import dinâmico.
 */

export type TrainerTodayReason = "trained" | "missing" | "expiring" | "pain";

export type TrainerTodayStudentInput = {
  id: string;
  name: string;
  avatar?: string;
  phone?: string;
  whatsapp?: string;
  status?: string;
  lastActivityAt?: string;
  workoutExpirationAt?: string;
  hasNoWorkout?: boolean;
};

export type TrainerTodayFeedbackInput = {
  studentId: string;
  hasPain: boolean;
  painRegion?: string;
  painLevel?: number;
  finishedAt?: string;
  createdAt?: string;
};

export type TrainerTodayItem = {
  studentId: string;
  name: string;
  firstName: string;
  avatar?: string;
  phone?: string;
  reason: TrainerTodayReason;
  detail: string;
  /** dias desde (missing/pain) ou até o vencimento (expiring; negativo = vencido) */
  days: number | null;
  whatsappMessage: string;
};

export type TrainerTodayPanel = {
  generatedAt: string;
  counts: Record<TrainerTodayReason, number>;
  sections: Record<TrainerTodayReason, TrainerTodayItem[]>;
  totalStudents: number;
};

export const TRAINER_TODAY_RULES = {
  missingDays: 5,
  expiringDays: 7,
  painWindowDays: 7,
} as const;

export const TRAINER_TODAY_LABELS: Record<TrainerTodayReason, string> = {
  trained: "Treinou hoje",
  missing: "Sumido",
  expiring: "Treino vencendo",
  pain: "Dor relatada",
};

const INACTIVE_STATUSES = new Set(["pausado", "inativo", "encerrado"]);
const DAY_MS = 24 * 60 * 60 * 1000;

function toDate(value?: string): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** Diferença em dias de calendário (b - a). */
export function calendarDayDiff(a: Date, b: Date) {
  return Math.round((startOfDay(b) - startOfDay(a)) / DAY_MS);
}

export function getFirstName(name: string) {
  return (name || "").trim().split(/\s+/)[0] || "aluno";
}

export function buildTodayWhatsAppMessage(reason: TrainerTodayReason, firstName: string, days?: number | null) {
  switch (reason) {
    case "trained":
      return `Oi, ${firstName}! Vi que você treinou hoje. Parabéns pela constância! Como se sentiu no treino?`;
    case "missing":
      return `Oi, ${firstName}, senti sua falta nos treinos${days ? ` nesses últimos ${days} dias` : ""}. Está tudo bem? Posso te ajudar a voltar ao ritmo?`;
    case "expiring":
      return days !== null && days !== undefined && days < 0
        ? `Oi, ${firstName}! Seu treino atual já venceu. Vou preparar o próximo; me conta como foram as últimas semanas?`
        : `Oi, ${firstName}! Seu treino atual vence em breve. Vou preparar o próximo; me conta como foram as últimas semanas?`;
    case "pain":
      return `Oi, ${firstName}, vi que você relatou dor no último treino. Como está agora? Vamos ajustar o que for preciso.`;
    default:
      return `Oi, ${firstName}!`;
  }
}

function lastTrainedAt(student: TrainerTodayStudentInput, feedbacks: TrainerTodayFeedbackInput[]): Date | null {
  let best = toDate(student.lastActivityAt);
  for (const feedback of feedbacks) {
    const date = toDate(feedback.finishedAt ?? feedback.createdAt);
    if (date && (!best || date.getTime() > best.getTime())) best = date;
  }
  return best;
}

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

/** Classifica os alunos nas seções do painel. Um aluno pode aparecer em mais de uma seção. */
export function buildTrainerTodayPanel(
  students: TrainerTodayStudentInput[],
  feedbacks: TrainerTodayFeedbackInput[],
  now: Date = new Date(),
): TrainerTodayPanel {
  const sections: Record<TrainerTodayReason, TrainerTodayItem[]> = {
    trained: [],
    missing: [],
    expiring: [],
    pain: [],
  };
  const feedbacksByStudent = new Map<string, TrainerTodayFeedbackInput[]>();
  for (const feedback of feedbacks) {
    const list = feedbacksByStudent.get(feedback.studentId) ?? [];
    list.push(feedback);
    feedbacksByStudent.set(feedback.studentId, list);
  }

  for (const student of students) {
    const firstName = getFirstName(student.name);
    const base = {
      studentId: student.id,
      name: student.name,
      firstName,
      avatar: student.avatar,
      phone: student.whatsapp || student.phone,
    };
    const own = feedbacksByStudent.get(student.id) ?? [];
    const active = !INACTIVE_STATUSES.has(String(student.status ?? ""));

    const trainedAt = lastTrainedAt(student, own);
    if (trainedAt) {
      const since = calendarDayDiff(trainedAt, now);
      if (since === 0) {
        sections.trained.push({
          ...base,
          reason: "trained",
          days: 0,
          detail: `Treinou às ${String(trainedAt.getHours()).padStart(2, "0")}:${String(trainedAt.getMinutes()).padStart(2, "0")}`,
          whatsappMessage: buildTodayWhatsAppMessage("trained", firstName),
        });
      } else if (active && since >= TRAINER_TODAY_RULES.missingDays) {
        sections.missing.push({
          ...base,
          reason: "missing",
          days: since,
          detail: `Sem treinar há ${plural(since, "dia", "dias")}`,
          whatsappMessage: buildTodayWhatsAppMessage("missing", firstName, since),
        });
      }
    }

    const expiresAt = toDate(student.workoutExpirationAt);
    if (active && expiresAt && !student.hasNoWorkout) {
      const until = calendarDayDiff(now, expiresAt);
      if (until <= TRAINER_TODAY_RULES.expiringDays) {
        sections.expiring.push({
          ...base,
          reason: "expiring",
          days: until,
          detail:
            until < 0
              ? `Vencido há ${plural(-until, "dia", "dias")}`
              : until === 0
                ? "Vence hoje"
                : `Vence em ${plural(until, "dia", "dias")}`,
          whatsappMessage: buildTodayWhatsAppMessage("expiring", firstName, until),
        });
      }
    }

    const recentPain = own
      .filter((feedback) => feedback.hasPain)
      .map((feedback) => ({ feedback, date: toDate(feedback.finishedAt ?? feedback.createdAt) }))
      .filter((entry): entry is { feedback: TrainerTodayFeedbackInput; date: Date } => Boolean(entry.date))
      .filter((entry) => {
        const since = calendarDayDiff(entry.date, now);
        return since >= 0 && since <= TRAINER_TODAY_RULES.painWindowDays;
      })
      .sort((a, b) => b.date.getTime() - a.date.getTime())[0];
    if (recentPain) {
      const since = calendarDayDiff(recentPain.date, now);
      const region = recentPain.feedback.painRegion ? ` (${recentPain.feedback.painRegion})` : "";
      sections.pain.push({
        ...base,
        reason: "pain",
        days: since,
        detail: `Dor${region} ${since === 0 ? "hoje" : since === 1 ? "ontem" : `há ${since} dias`}`,
        whatsappMessage: buildTodayWhatsAppMessage("pain", firstName),
      });
    }
  }

  sections.missing.sort((a, b) => (b.days ?? 0) - (a.days ?? 0));
  sections.expiring.sort((a, b) => (a.days ?? 0) - (b.days ?? 0));
  sections.pain.sort((a, b) => (a.days ?? 0) - (b.days ?? 0));
  sections.trained.sort((a, b) => a.name.localeCompare(b.name));

  return {
    generatedAt: now.toISOString(),
    totalStudents: students.length,
    sections,
    counts: {
      trained: sections.trained.length,
      missing: sections.missing.length,
      expiring: sections.expiring.length,
      pain: sections.pain.length,
    },
  };
}

/** Carrega o painel a partir dos stores locais (home do personal + feedbacks). */
export async function loadTrainerTodayPanel(trainerId: string): Promise<TrainerTodayPanel> {
  const [{ getTrainerHomeDashboard }, { listFeedbacksForTrainer }] = await Promise.all([
    import("./trainer-home-store"),
    import("./feedback-store"),
  ]);
  const [dashboard, feedbacks] = await Promise.all([
    getTrainerHomeDashboard(trainerId),
    listFeedbacksForTrainer(trainerId),
  ]);
  return buildTrainerTodayPanel(dashboard.students, feedbacks);
}
