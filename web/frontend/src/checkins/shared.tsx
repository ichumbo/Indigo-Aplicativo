import { Pill } from '../components/ui/Pill';

export interface Checkin {
  id: string;
  studentId: string;
  weekKey: string;
  sleep: number;
  energy: number;
  stress: number;
  diet: number;
  training: number;
  pain: { has: boolean; location?: string | null; intensity?: number | null };
  weightKg?: number | null;
  comment?: string | null;
  createdAt?: string;
}

export interface CheckinAlert {
  metric: string;
  message: string;
}

export interface StudentCheckins {
  studentId: string;
  studentName: string;
  avatar?: string | null;
  answeredThisWeek: boolean;
  latest: Checkin | null;
  previous: Checkin | null;
  alerts: CheckinAlert[];
  history: Checkin[];
}

export interface CheckinsResponse {
  currentWeek: string;
  summary: { students: number; answered: number; responseRate: number; alerts: number };
  students: StudentCheckins[];
}

/** Semana ISO "AAAA-Www" → "7–13 dez". */
export function weekRangeLabel(weekKey: string) {
  const months = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const [y, w] = weekKey.split('-W').map(Number);
  const jan4 = new Date(y, 0, 4);
  const start = new Date(y, 0, 4 - ((jan4.getDay() || 7) - 1) + (w - 1) * 7);
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
  return start.getMonth() === end.getMonth()
    ? `${start.getDate()}–${end.getDate()} ${months[end.getMonth()]}`
    : `${start.getDate()} ${months[start.getMonth()]}–${end.getDate()} ${months[end.getMonth()]}`;
}

const SERIOUS = new Set(['pain', 'sleep', 'stress', 'energy']);

export function AlertPills({ alerts }: { alerts: CheckinAlert[] }) {
  if (!alerts.length) return null;
  return (
    <div className="p3-row" style={{ gap: 6 }}>
      {alerts.map((a) => (
        <Pill key={a.message} tone={SERIOUS.has(a.metric) ? 'danger' : 'warning'} dot>{a.message}</Pill>
      ))}
    </div>
  );
}

export function Scores({ c }: { c: Checkin }) {
  const items = [
    { k: 'Sono', v: c.sleep, bad: c.sleep <= 2 },
    { k: 'Energia', v: c.energy, bad: c.energy <= 2 },
    { k: 'Estresse', v: c.stress, bad: c.stress >= 4 },
    { k: 'Dieta', v: c.diet, bad: c.diet < 3 },
    { k: 'Treino', v: c.training, bad: c.training < 3 },
  ];
  return (
    <div className="ck-scores">
      {items.map((i) => (
        <div key={i.k} className="ck-score" data-bad={i.bad}>
          <span>{i.k}</span>
          <b>{i.v}/5</b>
        </div>
      ))}
    </div>
  );
}

export function CheckinCard({ c }: { c: Checkin }) {
  return (
    <div className="dc-inner" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div className="p3-row">
        <b style={{ fontSize: 13 }}>Semana {weekRangeLabel(c.weekKey)}</b>
        <span className="p3-spacer" />
        {c.weightKg ? <Pill>{String(c.weightKg).replace('.', ',')} kg</Pill> : null}
        {c.pain.has ? <Pill tone="danger" dot>Dor {c.pain.intensity ?? 0}/10{c.pain.location ? ` · ${c.pain.location}` : ''}</Pill> : <Pill tone="success">Sem dor</Pill>}
      </div>
      <Scores c={c} />
      {c.comment ? <p style={{ fontSize: 13, color: 'var(--dc-text-2)' }}>“{c.comment}”</p> : null}
    </div>
  );
}
