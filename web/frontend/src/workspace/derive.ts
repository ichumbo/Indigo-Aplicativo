/** Regras de acompanhamento portadas de components/trainer-home (app do personal). Funções puras. */

export type Severity = 'danger' | 'warning' | 'info' | 'neutral';
export type AttentionKey = 'pain' | 'no-workout' | 'expiring' | 'expired' | 'feedback' | 'absent' | 'reassess';

export interface AttentionReason {
  key: AttentionKey;
  label: string;
  severity: Severity;
}

export interface StudentRow {
  id: string;
  name: string;
  avatar: string | null;
  goal: string;
  phone: string | null;
  status: string;
  active: boolean;
  planName: string | null;
  planId: string | null;
  validUntil: string | null;
  daysToExpire: number | null;
  lastActivityAt: string | null;
  daysSinceActivity: number | null;
  lastAssessmentAt: string | null;
  adherence: number | null;
  pendingFeedbacks: number;
  reasons: AttentionReason[];
  priority: number;
  searchText: string;
}

export interface RawStudent {
  id: string;
  full_name: string;
  avatar?: string | null;
  main_goal?: string | null;
  status?: string | null;
  created_at?: string | null;
  contact?: { phone?: string | null; whatsapp?: string | null } | null;
  follow_up_summary?: {
    lastActivityAt?: string;
    lastTrainingAt?: string;
    adherencePercent?: number;
    currentWorkoutName?: string;
  } | null;
  training_plans?: { id: string; name: string; status?: string; valid_until?: string | null }[];
  assessments?: { assessment_date?: string | null }[];
}

export interface RawFeedback {
  id: string;
  student_id: string;
  status?: string | null;
  has_pain?: boolean | null;
  created_at?: string | null;
}

export const ABSENT_DAYS = 7;
export const EXPIRING_DAYS = 15;
export const REASSESS_DAYS = 90;

const DAY = 86_400_000;

function daysBetween(fromIso: string, now: number) {
  const t = Date.parse(fromIso);
  return Number.isNaN(t) ? null : Math.floor((now - t) / DAY);
}

const SEVERITY_WEIGHT: Record<Severity, number> = { danger: 100, warning: 40, info: 15, neutral: 5 };

export function deriveStudents(raw: RawStudent[], feedbacks: RawFeedback[], now = Date.now()): StudentRow[] {
  const pendingByStudent = new Map<string, { count: number; pain: boolean }>();
  for (const f of feedbacks) {
    if (f.status && f.status !== 'novo') continue;
    const cur = pendingByStudent.get(f.student_id) ?? { count: 0, pain: false };
    cur.count += 1;
    if (f.has_pain) cur.pain = true;
    pendingByStudent.set(f.student_id, cur);
  }

  return raw.map((s) => {
    const active = (s.status ?? 'ativo') === 'ativo';
    const plan = s.training_plans?.[0] ?? null;
    const validUntil = plan?.valid_until ?? null;
    const daysToExpire = validUntil ? -(daysBetween(validUntil, now) ?? 0) : null;
    const fu = s.follow_up_summary ?? {};
    const lastActivityAt = fu.lastActivityAt ?? fu.lastTrainingAt ?? null;
    const daysSinceActivity = lastActivityAt ? daysBetween(lastActivityAt, now) : null;
    const daysSinceCreated = s.created_at ? daysBetween(s.created_at, now) : null;
    // Recém-cadastrado (< 7 dias) sem atividade ainda não conta como "Parado".
    const isNew = daysSinceCreated !== null && daysSinceCreated < ABSENT_DAYS;
    const lastAssessmentAt = s.assessments?.[0]?.assessment_date ?? null;
    const daysSinceAssessment = lastAssessmentAt ? daysBetween(lastAssessmentAt, now) : null;
    const pending = pendingByStudent.get(s.id);

    const reasons: AttentionReason[] = [];
    if (active) {
      if (pending?.pain) reasons.push({ key: 'pain', label: 'Relato de dor', severity: 'danger' });
      if (!plan) reasons.push({ key: 'no-workout', label: 'Sem treino ativo', severity: 'warning' });
      else if (daysToExpire !== null && daysToExpire < 0) reasons.push({ key: 'expired', label: 'Treino vencido', severity: 'danger' });
      else if (daysToExpire !== null && daysToExpire <= EXPIRING_DAYS) reasons.push({ key: 'expiring', label: 'Treino vencendo', severity: 'warning' });
      if (pending && pending.count > 0) reasons.push({ key: 'feedback', label: 'Feedback pendente', severity: 'info' });
      if (daysSinceActivity === null ? !isNew : daysSinceActivity >= ABSENT_DAYS) reasons.push({ key: 'absent', label: 'Parado', severity: 'neutral' });
      if (daysSinceAssessment === null || daysSinceAssessment >= REASSESS_DAYS) reasons.push({ key: 'reassess', label: 'Reavaliação', severity: 'neutral' });
    }

    const name = s.full_name ?? 'Aluno';
    const goal = s.main_goal ?? '';
    return {
      id: s.id,
      name,
      avatar: s.avatar ?? null,
      goal,
      phone: s.contact?.whatsapp ?? s.contact?.phone ?? null,
      status: s.status ?? 'ativo',
      active,
      planName: plan?.name ?? null,
      planId: plan?.id ?? null,
      validUntil,
      daysToExpire,
      lastActivityAt,
      daysSinceActivity,
      lastAssessmentAt,
      // Sem atividade registrada a adesão do backend é um default (100%), não um dado real.
      adherence: typeof fu.adherencePercent === 'number' && lastActivityAt ? fu.adherencePercent : null,
      pendingFeedbacks: pending?.count ?? 0,
      reasons,
      priority: reasons.reduce((acc, r) => acc + SEVERITY_WEIGHT[r.severity], 0),
      searchText: `${name} ${goal} ${plan?.name ?? ''}`.toLowerCase(),
    };
  });
}

export function countReason(rows: StudentRow[], key: AttentionKey) {
  let n = 0;
  for (const r of rows) if (r.reasons.some((x) => x.key === key)) n += 1;
  return n;
}

export function relativeDays(days: number | null) {
  if (days === null) return 'Sem registro';
  if (days <= 0) return 'Hoje';
  if (days === 1) return 'Ontem';
  if (days < 30) return `${days} dias`;
  const months = Math.floor(days / 30);
  return months === 1 ? '1 mês' : `${months} meses`;
}

const dateFmt = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' });
export function shortDate(iso: string | null) {
  if (!iso) return '—';
  const t = Date.parse(iso);
  return Number.isNaN(t) ? '—' : dateFmt.format(t).replace('.', '');
}
