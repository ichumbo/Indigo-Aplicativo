// Calendário "Minha atividade": semanas seguidas e grade do mês (semana começa na segunda).

export type CalendarDay = {
  key: string; // AAAA-MM-DD
  day: number;
  inMonth: boolean;
  trained: boolean;
  isToday: boolean;
};

export type CalendarWeek = { days: CalendarDay[]; isCurrent: boolean };

export const MONTH_NAMES = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

export const WEEKDAY_LABELS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

const pad = (n: number) => String(n).padStart(2, "0");

export function dateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function parseKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** Segunda-feira da semana da data. */
export function weekStart(d: Date): Date {
  const s = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const offset = (s.getDay() + 6) % 7;
  s.setDate(s.getDate() - offset);
  return s;
}

/** Semanas seguidas com pelo menos um treino. A semana atual sem treino ainda não quebra a sequência. */
export function weeksInARow(trainedKeys: string[], today = new Date()): number {
  const weeks = new Set(trainedKeys.map((k) => dateKey(weekStart(parseKey(k)))));
  const cursor = weekStart(today);
  if (!weeks.has(dateKey(cursor))) cursor.setDate(cursor.getDate() - 7);
  let count = 0;
  while (weeks.has(dateKey(cursor))) {
    count += 1;
    cursor.setDate(cursor.getDate() - 7);
  }
  return count;
}

export function buildMonthGrid(year: number, month: number, trainedKeys: string[], today = new Date()): CalendarWeek[] {
  const trained = new Set(trainedKeys);
  const todayKey = dateKey(today);
  const currentWeekKey = dateKey(weekStart(today));
  const first = new Date(year, month, 1);
  const last = new Date(year, month + 1, 0);
  const cursor = weekStart(first);
  const weeks: CalendarWeek[] = [];
  while (cursor <= last) {
    const isCurrent = dateKey(cursor) === currentWeekKey;
    const days: CalendarDay[] = [];
    for (let i = 0; i < 7; i += 1) {
      const key = dateKey(cursor);
      days.push({
        key,
        day: cursor.getDate(),
        inMonth: cursor.getMonth() === month,
        trained: trained.has(key),
        isToday: key === todayKey,
      });
      cursor.setDate(cursor.getDate() + 1);
    }
    weeks.push({ days, isCurrent });
  }
  return weeks;
}

export function trainedInMonth(trainedKeys: string[], year: number, month: number): string[] {
  const prefix = `${year}-${pad(month + 1)}-`;
  return [...new Set(trainedKeys.filter((k) => k.startsWith(prefix)))].sort().reverse();
}
