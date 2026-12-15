/** Helpers do financeiro (porte de services/finance-logic.ts do app). Valores em centavos. */

export type Periodicity = 'monthly' | 'quarterly' | 'semiannual' | 'single' | 'package';
export type PaymentMethod = 'pix' | 'card' | 'cash' | 'transfer';
export type ChargeKind = 'cancelled' | 'paid' | 'overdue' | 'due_today' | 'upcoming';

export interface BillingPlan {
  id: string;
  studentId: string;
  studentName: string;
  phone: string | null;
  amountCents: number;
  dueDay: number;
  periodicity: Periodicity;
  startDate: string;
  status: 'active' | 'paused';
  lessons: number | null;
}

export interface BillingCharge {
  id: string;
  planId: string;
  studentId: string;
  studentName: string;
  studentAvatar?: string | null;
  phone: string | null;
  amountCents: number;
  dueDate: string;
  paidAt: string | null;
  method: PaymentMethod | null;
  cancelledAt: string | null;
  status: { kind: ChargeKind; days?: number; label: string };
}

export const PERIODICITY_LABEL: Record<Periodicity, string> = {
  monthly: 'Mensal',
  quarterly: 'Trimestral',
  semiannual: 'Semestral',
  single: 'Avulso',
  package: 'Pacote de aulas',
};

export const METHOD_LABEL: Record<PaymentMethod, string> = { pix: 'Pix', card: 'Cartão', cash: 'Dinheiro', transfer: 'Transferência' };

export const DEFAULT_MESSAGE_TEMPLATE =
  'Oi, {nome}! Passando para lembrar da mensalidade de {valor} com vencimento em {vencimento}. Chave Pix: {pix}. Qualquer dúvida, me chama. Obrigado!';

const pad = (n: number) => String(n).padStart(2, '0');

export function todayKey(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split('-').map(Number);
  const total = y * 12 + (m - 1) + delta;
  return `${Math.floor(total / 12)}-${pad((total % 12) + 1)}`;
}

const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const MONTHS_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

export function monthLabel(month: string, full = true) {
  const [y, m] = month.split('-').map(Number);
  return full ? `${MONTHS[m - 1]} ${y}` : MONTHS_SHORT[m - 1];
}

export function formatDateBR(key?: string | null) {
  if (!key) return '—';
  const [y, m, d] = key.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

/** 123456 → "R$ 1.234,56" */
export function formatBRL(cents: number) {
  const neg = cents < 0;
  const abs = Math.round(Math.abs(cents));
  const int = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${neg ? '-' : ''}R$ ${int},${pad(abs % 100)}`;
}

/** "1.234,56" | "1234.5" | "R$ 250" → centavos; inválido → null. */
export function parseBRL(input: string): number | null {
  const raw = String(input ?? '').replace(/R\$|\s/g, '');
  if (!raw) return null;
  let n = raw;
  if (raw.includes(',')) n = raw.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(raw)) n = raw.replace(/\./g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(n)) return null;
  return Math.round(Number(n) * 100);
}

export function buildChargeMessage(template: string, vars: { nome: string; valor: string; vencimento: string; pix: string }) {
  const first = vars.nome.trim().split(/\s+/)[0] || vars.nome;
  const map: Record<string, string> = { nome: first, valor: vars.valor, vencimento: vars.vencimento, pix: vars.pix || '(informe sua chave Pix)' };
  return (template || DEFAULT_MESSAGE_TEMPLATE).replace(/\{(nome|valor|vencimento|pix)\}/g, (_, k: string) => map[k]);
}

/** Telefone BR → dígitos com DDI 55; inválido → null. */
export function normalizeWhatsappPhone(phone?: string | null) {
  let d = String(phone ?? '').replace(/\D/g, '').replace(/^0+/, '');
  if (!d) return null;
  if (d.length === 10 || d.length === 11) d = `55${d}`;
  return d.length >= 12 && d.length <= 13 ? d : null;
}

/** Link wa.me com o texto. Sem telefone válido, o WhatsApp abre para escolher o contato. */
export function whatsappLink(phone: string | null | undefined, text: string) {
  const p = normalizeWhatsappPhone(phone);
  return `https://wa.me/${p ?? ''}?text=${encodeURIComponent(text)}`;
}

export const STATUS_TONE: Record<ChargeKind, 'danger' | 'warning' | 'success' | 'neutral' | 'info'> = {
  overdue: 'danger',
  due_today: 'warning',
  upcoming: 'info',
  paid: 'success',
  cancelled: 'neutral',
};

const SETTINGS_KEY = 'dc_finance_settings_v1';
/** Cache local das preferências (a fonte da verdade é GET/PUT /billing/settings). */
export interface FinanceSettings {
  pixKey: string;
  template: string;
}
export function loadFinanceSettings(): FinanceSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}');
    return { pixKey: String(raw.pixKey ?? ''), template: String(raw.template || DEFAULT_MESSAGE_TEMPLATE) };
  } catch {
    return { pixKey: '', template: DEFAULT_MESSAGE_TEMPLATE };
  }
}
export function saveFinanceSettings(s: FinanceSettings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
}
export function hasLocalFinanceSettings() {
  try {
    return localStorage.getItem(SETTINGS_KEY) !== null;
  } catch {
    return false;
  }
}

/** Preferências de cobrança persistidas no servidor. */
export interface BillingSettings {
  pixKey: string;
  messageTemplate: string;
  daysBefore: number;
  remindDueToday: boolean;
  remindOverdue: boolean;
  isDefault?: boolean;
  updatedAt?: string | null;
}

export const DEFAULT_BILLING_SETTINGS: BillingSettings = {
  pixKey: '',
  messageTemplate: DEFAULT_MESSAGE_TEMPLATE,
  daysBefore: 3,
  remindDueToday: true,
  remindOverdue: true,
};

/** Primeira vez: servidor ainda sem preferências + navegador com Pix/mensagem salvos → migrar. */
export function shouldMigrateLocalSettings(server: Pick<BillingSettings, 'isDefault'>, hasLocal: boolean, local: FinanceSettings) {
  return Boolean(server.isDefault) && hasLocal && (local.pixKey.trim() !== '' || local.template.trim() !== DEFAULT_MESSAGE_TEMPLATE);
}

/** Corpo do PUT /billing/settings. */
export function settingsPayload(s: BillingSettings) {
  return {
    pixKey: s.pixKey.trim() || null,
    messageTemplate: s.messageTemplate.trim() || null,
    daysBefore: Math.min(15, Math.max(0, Math.round(Number(s.daysBefore) || 0))),
    remindDueToday: Boolean(s.remindDueToday),
    remindOverdue: Boolean(s.remindOverdue),
  };
}

export interface BillingReminder {
  chargeId: string;
  studentId: string;
  studentName: string;
  studentAvatar?: string | null;
  phone: string | null;
  amountCents: number;
  dueDate: string;
  kind: 'overdue' | 'due_today' | 'upcoming';
  days: number;
  label: string;
  message: string;
  whatsappUrl: string;
  remindedAt: string | null;
  remindedToday: boolean;
}

export function chargeMessage(c: Pick<BillingCharge, 'studentName' | 'amountCents' | 'dueDate'>, settings = loadFinanceSettings()) {
  return buildChargeMessage(settings.template, {
    nome: c.studentName,
    valor: formatBRL(c.amountCents),
    vencimento: formatDateBR(c.dueDate),
    pix: settings.pixKey,
  });
}

export function apiError(e: unknown, fallback: string) {
  return (e as { response?: { data?: { message?: string } } }).response?.data?.message ?? fallback;
}
