/**
 * Lógica pura do módulo "Cobrança e financeiro" do personal.
 * Sem React Native / AsyncStorage: testável em node (tests/finance-logic.test.js).
 * Valores sempre em centavos (inteiros) para evitar erro de ponto flutuante.
 * Datas como chave local "YYYY-MM-DD".
 */

export type Periodicity = "monthly" | "quarterly" | "semiannual" | "single" | "package";
export type PlanStatus = "active" | "paused";
export type PaymentMethod = "pix" | "card" | "cash" | "transfer";

export type FinancePlan = {
  id: string;
  trainerId: string;
  studentId: string;
  studentName: string;
  phone?: string;
  amountCents: number;
  /** 1..31. Em meses curtos vira o último dia (31 → 28/29/30). */
  dueDay: number;
  periodicity: Periodicity;
  /** YYYY-MM-DD */
  startDate: string;
  status: PlanStatus;
  /** Só para "package". */
  lessons?: number;
  createdAt: string;
  updatedAt: string;
};

export type FinanceCharge = {
  /** Determinístico: `${planId}:${dueDate}` (gera de novo sem duplicar). */
  id: string;
  trainerId: string;
  planId: string;
  studentId: string;
  studentName: string;
  amountCents: number;
  dueDate: string;
  paidAt?: string;
  method?: PaymentMethod;
  cancelledAt?: string;
};

export type FinanceReminderSettings = {
  enabled: boolean;
  dueToday: boolean;
  overdue: boolean;
  hour: number;
  minute: number;
};

export type FinanceSettings = {
  pixKey: string;
  messageTemplate: string;
  defaultMethod: PaymentMethod;
  reminders: FinanceReminderSettings;
};

export type ChargeStatus =
  | { kind: "cancelled" }
  | { kind: "paid"; paidAt: string; method?: PaymentMethod }
  | { kind: "overdue"; days: number }
  | { kind: "due_today" }
  | { kind: "upcoming"; days: number };

export const PERIODICITY_LABEL: Record<Periodicity, string> = {
  monthly: "Mensal",
  quarterly: "Trimestral",
  semiannual: "Semestral",
  single: "Avulso",
  package: "Pacote de aulas",
};

export const METHOD_LABEL: Record<PaymentMethod, string> = {
  pix: "Pix",
  card: "Cartão",
  cash: "Dinheiro",
  transfer: "Transferência",
};

export const DEFAULT_MESSAGE_TEMPLATE =
  "Oi, {nome}! Passando para lembrar da mensalidade de {valor} com vencimento em {vencimento}. Chave Pix: {pix}. Qualquer dúvida, me chama. Obrigado!";

export const DEFAULT_FINANCE_SETTINGS: FinanceSettings = {
  pixKey: "",
  messageTemplate: DEFAULT_MESSAGE_TEMPLATE,
  defaultMethod: "pix",
  reminders: { enabled: false, dueToday: true, overdue: true, hour: 9, minute: 0 },
};

/* ------------------------------------------------------------------ */
/* Datas                                                              */
/* ------------------------------------------------------------------ */

const pad = (n: number) => String(n).padStart(2, "0");

export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.slice(0, 10).split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function isValidDateKey(key: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const d = parseDateKey(key);
  return toDateKey(d) === key;
}

export function daysInMonth(year: number, month0: number): number {
  return new Date(year, month0 + 1, 0).getDate();
}

/** Dia de vencimento ajustado ao mês (31 em fevereiro → 28/29). */
export function dueDateIn(year: number, month0: number, dueDay: number): string {
  const day = Math.min(Math.max(1, Math.floor(dueDay)), daysInMonth(year, month0));
  return `${year}-${pad(month0 + 1)}-${pad(day)}`;
}

/** Diferença em dias de calendário (b - a), imune a horário de verão. */
export function diffDays(a: string, b: string): number {
  const [ay, am, ad] = a.split("-").map(Number);
  const [by, bm, bd] = b.split("-").map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000);
}

export type MonthKey = string; // "YYYY-MM"

export const monthOf = (dateKey: string): MonthKey => dateKey.slice(0, 7);

export function shiftMonth(month: MonthKey, delta: number): MonthKey {
  const [y, m] = month.split("-").map(Number);
  const total = y * 12 + (m - 1) + delta;
  return `${Math.floor(total / 12)}-${pad((total % 12) + 1)}`;
}

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const MONTHS_FULL = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

export function monthLabel(month: MonthKey, full = false): string {
  const [y, m] = month.split("-").map(Number);
  return full ? `${MONTHS_FULL[m - 1]} ${y}` : MONTHS[m - 1];
}

export function formatDateBR(key: string): string {
  const [y, m, d] = key.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

/* ------------------------------------------------------------------ */
/* Dinheiro                                                           */
/* ------------------------------------------------------------------ */

/** 123456 → "R$ 1.234,56" (formatação manual: igual em iOS/Android/web/node). */
export function formatBRL(cents: number): string {
  const negative = cents < 0;
  const abs = Math.round(Math.abs(cents));
  const reais = Math.floor(abs / 100);
  const centavos = abs % 100;
  const int = String(reais).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${negative ? "-" : ""}R$ ${int},${pad(centavos)}`;
}

/** "1.234,56" | "1234.5" | "R$ 250" → centavos. Inválido → null. */
export function parseBRL(input: string): number | null {
  const raw = String(input ?? "").replace(/R\$|\s/g, "");
  if (!raw) return null;
  let normalized = raw;
  if (raw.includes(",")) normalized = raw.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(raw)) normalized = raw.replace(/\./g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  return Math.round(Number(normalized) * 100);
}

/* ------------------------------------------------------------------ */
/* Geração de cobranças                                               */
/* ------------------------------------------------------------------ */

const PERIOD_MONTHS: Partial<Record<Periodicity, number>> = { monthly: 1, quarterly: 3, semiannual: 6 };

export const isRecurring = (p: Periodicity) => Boolean(PERIOD_MONTHS[p]);

/** Datas de vencimento do plano até `untilKey` (inclusive). */
export function planDueDates(plan: Pick<FinancePlan, "dueDay" | "periodicity" | "startDate">, untilKey: string): string[] {
  if (!isValidDateKey(plan.startDate)) return [];
  if (!isRecurring(plan.periodicity)) return plan.startDate <= untilKey ? [plan.startDate] : [];
  const step = PERIOD_MONTHS[plan.periodicity]!;
  const start = parseDateKey(plan.startDate);
  let year = start.getFullYear();
  let month0 = start.getMonth();
  // Se o vencimento do mês de início já passou, a primeira cobrança é no mês seguinte.
  if (dueDateIn(year, month0, plan.dueDay) < plan.startDate) {
    month0 += 1;
    if (month0 > 11) { month0 = 0; year += 1; }
  }
  const out: string[] = [];
  for (let guard = 0; guard < 600; guard += 1) {
    const due = dueDateIn(year, month0, plan.dueDay);
    if (due > untilKey) break;
    out.push(due);
    month0 += step;
    year += Math.floor(month0 / 12);
    month0 %= 12;
  }
  return out;
}

export const chargeId = (planId: string, dueDate: string) => `${planId}:${dueDate}`;

/**
 * Gera as cobranças faltantes do plano até o fim do mês de `todayKey` (horizonte opcional).
 * Idempotente: nunca duplica nem altera cobranças existentes (pagas/canceladas ficam como estão).
 * Plano pausado não gera novas.
 */
export function generateCharges(plan: FinancePlan, existing: FinanceCharge[], todayKey: string, horizonKey?: string): FinanceCharge[] {
  if (plan.status !== "active") return [];
  const t = parseDateKey(todayKey);
  const until = horizonKey ?? dueDateIn(t.getFullYear(), t.getMonth(), 31);
  const have = new Set(existing.filter((c) => c.planId === plan.id).map((c) => c.id));
  return planDueDates(plan, until)
    .filter((due) => !have.has(chargeId(plan.id, due)))
    .map((due) => ({
      id: chargeId(plan.id, due),
      trainerId: plan.trainerId,
      planId: plan.id,
      studentId: plan.studentId,
      studentName: plan.studentName,
      amountCents: plan.amountCents,
      dueDate: due,
    }));
}

export function syncAllCharges(plans: FinancePlan[], charges: FinanceCharge[], todayKey: string): FinanceCharge[] {
  const added = plans.flatMap((plan) => generateCharges(plan, charges, todayKey));
  return added.length ? [...charges, ...added] : charges;
}

/* ------------------------------------------------------------------ */
/* Status                                                             */
/* ------------------------------------------------------------------ */

export function chargeStatus(charge: FinanceCharge, todayKey: string): ChargeStatus {
  if (charge.cancelledAt) return { kind: "cancelled" };
  if (charge.paidAt) return { kind: "paid", paidAt: charge.paidAt, method: charge.method };
  const d = diffDays(todayKey, charge.dueDate);
  if (d < 0) return { kind: "overdue", days: -d };
  if (d === 0) return { kind: "due_today" };
  return { kind: "upcoming", days: d };
}

export function statusLabel(status: ChargeStatus): string {
  switch (status.kind) {
    case "cancelled": return "Cancelado";
    case "paid": return `Pago em ${formatDateBR(status.paidAt)}${status.method ? ` · ${METHOD_LABEL[status.method]}` : ""}`;
    case "overdue": return status.days === 1 ? "Em atraso há 1 dia" : `Em atraso há ${status.days} dias`;
    case "due_today": return "Vence hoje";
    case "upcoming": return status.days === 1 ? "Vence amanhã" : `Vence em ${status.days} dias`;
  }
}

export const markPaid = (c: FinanceCharge, method: PaymentMethod, paidAtKey: string): FinanceCharge =>
  ({ ...c, paidAt: paidAtKey, method, cancelledAt: undefined });
export const undoPaid = (c: FinanceCharge): FinanceCharge => ({ ...c, paidAt: undefined, method: undefined });
export const cancelCharge = (c: FinanceCharge, atKey: string): FinanceCharge => ({ ...c, cancelledAt: atKey, paidAt: undefined, method: undefined });
export const restoreCharge = (c: FinanceCharge): FinanceCharge => ({ ...c, cancelledAt: undefined });

/* ------------------------------------------------------------------ */
/* Painel                                                             */
/* ------------------------------------------------------------------ */

export type MonthSummary = {
  month: MonthKey;
  receivedCents: number;
  expectedCents: number;
  overdueCents: number;
  overdueCount: number;
  upcomingCount: number;
  paidCount: number;
};

/**
 * Recebido = pagamentos com data de pagamento no mês (caixa).
 * Previsto = cobranças com vencimento no mês, não canceladas.
 * Em atraso = cobranças com vencimento no mês ainda em aberto e vencidas.
 */
export function monthSummary(charges: FinanceCharge[], month: MonthKey, todayKey: string): MonthSummary {
  const s: MonthSummary = { month, receivedCents: 0, expectedCents: 0, overdueCents: 0, overdueCount: 0, upcomingCount: 0, paidCount: 0 };
  for (const c of charges) {
    if (c.paidAt && monthOf(c.paidAt) === month && !c.cancelledAt) s.receivedCents += c.amountCents;
    if (monthOf(c.dueDate) !== month || c.cancelledAt) continue;
    s.expectedCents += c.amountCents;
    const st = chargeStatus(c, todayKey);
    if (st.kind === "paid") s.paidCount += 1;
    else if (st.kind === "overdue") { s.overdueCents += c.amountCents; s.overdueCount += 1; }
    else s.upcomingCount += 1;
  }
  return s;
}

export type RevenuePoint = { month: MonthKey; label: string; receivedCents: number; ratio: number };

/** Faturamento (recebido) dos últimos `count` meses terminando em `endMonth`. ratio 0..1 p/ barra relativa. */
export function revenueHistory(charges: FinanceCharge[], endMonth: MonthKey, count = 6): RevenuePoint[] {
  const months = Array.from({ length: count }, (_, i) => shiftMonth(endMonth, i - (count - 1)));
  const totals = new Map(months.map((m) => [m, 0]));
  for (const c of charges) {
    if (!c.paidAt || c.cancelledAt) continue;
    const m = monthOf(c.paidAt);
    if (totals.has(m)) totals.set(m, (totals.get(m) ?? 0) + c.amountCents);
  }
  const max = Math.max(0, ...totals.values());
  return months.map((m) => {
    const v = totals.get(m) ?? 0;
    return { month: m, label: monthLabel(m), receivedCents: v, ratio: max > 0 ? v / max : 0 };
  });
}

export type ChargeFilter = "all" | "overdue" | "upcoming" | "paid";

/** Lista do mês filtrada e ordenada (atrasadas mais antigas primeiro, depois a vencer, pagas por último). */
export function chargesForMonth(charges: FinanceCharge[], month: MonthKey, filter: ChargeFilter, todayKey: string): FinanceCharge[] {
  const rank = (c: FinanceCharge) => {
    const k = chargeStatus(c, todayKey).kind;
    return k === "overdue" ? 0 : k === "due_today" ? 1 : k === "upcoming" ? 2 : k === "paid" ? 3 : 4;
  };
  return charges
    .filter((c) => monthOf(c.dueDate) === month)
    .filter((c) => {
      const k = chargeStatus(c, todayKey).kind;
      if (filter === "overdue") return k === "overdue";
      if (filter === "upcoming") return k === "upcoming" || k === "due_today";
      if (filter === "paid") return k === "paid";
      return true;
    })
    .sort((a, b) => rank(a) - rank(b) || a.dueDate.localeCompare(b.dueDate) || a.studentName.localeCompare(b.studentName));
}

/** Situação financeira resumida de um aluno (para o badge). */
export type StudentFinanceState =
  | { kind: "none" }
  | { kind: "paused" }
  | { kind: "overdue"; days: number; amountCents: number }
  | { kind: "due_today"; amountCents: number }
  | { kind: "upcoming"; days: number; amountCents: number }
  | { kind: "ok" };

export function studentFinanceState(studentId: string, plans: FinancePlan[], charges: FinanceCharge[], todayKey: string): StudentFinanceState {
  const plan = plans.find((p) => p.studentId === studentId);
  if (!plan) return { kind: "none" };
  const open = charges
    .filter((c) => c.studentId === studentId && !c.paidAt && !c.cancelledAt)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const overdue = open.filter((c) => c.dueDate < todayKey);
  if (overdue.length) {
    return { kind: "overdue", days: diffDays(overdue[0].dueDate, todayKey), amountCents: overdue.reduce((s, c) => s + c.amountCents, 0) };
  }
  if (plan.status === "paused") return { kind: "paused" };
  const next = open[0];
  if (next?.dueDate === todayKey) return { kind: "due_today", amountCents: next.amountCents };
  if (next) {
    const days = diffDays(todayKey, next.dueDate);
    if (days <= 5) return { kind: "upcoming", days, amountCents: next.amountCents };
  }
  return { kind: "ok" };
}

/* ------------------------------------------------------------------ */
/* Mensagem / WhatsApp                                                */
/* ------------------------------------------------------------------ */

export type MessageVars = { nome: string; valor: string; vencimento: string; pix: string; personal?: string };

export function buildChargeMessage(template: string, vars: MessageVars): string {
  const firstName = vars.nome.trim().split(/\s+/)[0] || vars.nome;
  const map: Record<string, string> = {
    nome: firstName,
    valor: vars.valor,
    vencimento: vars.vencimento,
    pix: vars.pix || "(informe sua chave Pix)",
    personal: vars.personal ?? "",
  };
  return (template || DEFAULT_MESSAGE_TEMPLATE).replace(/\{(nome|valor|vencimento|pix|personal)\}/g, (_, k: string) => map[k]);
}

/** Telefone BR → só dígitos com DDI 55. Inválido → null. */
export function normalizeWhatsappPhone(phone?: string): string | null {
  let digits = String(phone ?? "").replace(/\D/g, "");
  if (!digits) return null;
  digits = digits.replace(/^0+/, "");
  if (digits.length === 10 || digits.length === 11) digits = `55${digits}`;
  return digits.length >= 12 && digits.length <= 13 ? digits : null;
}

/** Link wa.me. Sem telefone válido abre o WhatsApp para o personal escolher o contato. */
export function whatsappUrl(phone: string | undefined, text: string): string {
  const n = normalizeWhatsappPhone(phone);
  const q = `text=${encodeURIComponent(text)}`;
  return n ? `https://wa.me/${n}?${q}` : `https://wa.me/?${q}`;
}

/* ------------------------------------------------------------------ */
/* Lembretes locais (para o PERSONAL)                                 */
/* ------------------------------------------------------------------ */

export type ReminderItem = { key: string; date: Date; title: string; body: string };

/**
 * Lembretes a agendar: um por dia com vencimentos (próximos `daysAhead` dias) e
 * um resumo de atrasados no próximo horário configurado. Nada é enviado ao aluno.
 */
export function planFinanceReminders(charges: FinanceCharge[], settings: FinanceReminderSettings, now: Date, daysAhead = 45): ReminderItem[] {
  if (!settings.enabled) return [];
  const todayKey = toDateKey(now);
  const items: ReminderItem[] = [];
  const at = (key: string) => {
    const d = parseDateKey(key);
    d.setHours(settings.hour, settings.minute, 0, 0);
    return d;
  };
  const open = charges.filter((c) => !c.paidAt && !c.cancelledAt);

  if (settings.dueToday) {
    const byDay = new Map<string, FinanceCharge[]>();
    for (const c of open) {
      const d = diffDays(todayKey, c.dueDate);
      if (d < 0 || d > daysAhead) continue;
      byDay.set(c.dueDate, [...(byDay.get(c.dueDate) ?? []), c]);
    }
    for (const [day, list] of byDay) {
      const date = at(day);
      if (date.getTime() <= now.getTime()) continue;
      const total = list.reduce((s, c) => s + c.amountCents, 0);
      const names = list.map((c) => c.studentName.split(" ")[0]).slice(0, 3).join(", ");
      items.push({
        key: `due_${day}`,
        date,
        title: list.length === 1 ? "Mensalidade vence hoje" : `${list.length} mensalidades vencem hoje`,
        body: `${names}${list.length > 3 ? " e outros" : ""} · ${formatBRL(total)}`,
      });
    }
  }

  if (settings.overdue) {
    const late = open.filter((c) => c.dueDate < todayKey);
    if (late.length) {
      let date = at(todayKey);
      if (date.getTime() <= now.getTime()) date = new Date(date.getTime() + 86400000);
      const total = late.reduce((s, c) => s + c.amountCents, 0);
      const people = new Set(late.map((c) => c.studentId)).size;
      items.push({
        key: "overdue",
        date,
        title: people === 1 ? "1 aluno com pagamento em atraso" : `${people} alunos com pagamento em atraso`,
        body: `${formatBRL(total)} em aberto. Toque para cobrar.`,
      });
    }
  }
  return items.sort((a, b) => a.date.getTime() - b.date.getTime());
}
