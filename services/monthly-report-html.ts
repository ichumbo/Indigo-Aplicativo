// Relatório mensal do aluno: montagem de dados + HTML (lógica pura, testável em node).
import { buildMonthGrid, dateKey, trainedInMonth } from "./activity-calendar-service";
import { type HydrationDay, type LoadSet, computePersonalRecords } from "./achievements-logic";
import { type WeeklyCheckin, checkinsInMonth, weekRangeLabel } from "./checkin-logic";

export const REPORT_MONTHS = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

export type ReportBranding = {
  primaryColor?: string;
  businessName?: string;
  displayName?: string;
  professionalId?: string;
  logoUrl?: string | null;
};

export type ReportWeightPoint = { date: string; weightKg: number };

export type MonthlyReportInput = {
  year: number;
  month: number; // 0–11
  studentName: string;
  trainedKeys: string[];
  goalDays?: number; // meta de dias no mês
  weights: ReportWeightPoint[];
  sets: LoadSet[];
  hydration: HydrationDay[];
  checkins: WeeklyCheckin[];
  trainerNote?: string;
};

export type ExerciseMonthStat = { exerciseName: string; load: number; unit: string; date: string; isRecord: boolean; previousBest?: number };

export type MonthlyReportData = {
  year: number;
  month: number;
  monthLabel: string;
  studentName: string;
  trainedDays: string[];
  goalDays: number;
  weights: ReportWeightPoint[];
  weightDelta?: number;
  exercises: ExerciseMonthStat[];
  hydrationAvgMl?: number;
  hydrationAvgTargetMl?: number;
  hydrationDays: number;
  checkins: WeeklyCheckin[];
  trainerNote?: string;
};

const pad = (n: number) => String(n).padStart(2, "0");

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function safeColor(value?: string, fallback = "#D90000"): string {
  return value && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value) ? value : fallback;
}

function safeImageUrl(value?: string | null): string | null {
  if (!value) return null;
  if (/^https:\/\/[^\s"'<>]+$/i.test(value)) return value;
  if (/^data:image\/(png|jpe?g|webp);base64,[a-z0-9+/=]+$/i.test(value)) return value;
  return null;
}

function toKey(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value).slice(0, 10) : dateKey(d);
}

const fmtNum = (n: number, digits = 1) => (Number.isInteger(n) ? String(n) : n.toFixed(digits)).replace(".", ",");
const shortDate = (key: string) => {
  const [, m, d] = key.split("-");
  return `${d}/${m}`;
};

/** Consolida os dados brutos do mês (sem IO). Meta padrão: 3 dias por semana do mês. */
export function buildMonthlyReportData(input: MonthlyReportInput): MonthlyReportData {
  const { year, month } = input;
  const prefix = `${year}-${pad(month + 1)}-`;
  const trainedDays = trainedInMonth(input.trainedKeys, year, month).sort();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const goalDays = input.goalDays && input.goalDays > 0 ? Math.round(input.goalDays) : Math.round((daysInMonth / 7) * 3);

  const weights = input.weights
    .map((w) => ({ date: toKey(w.date), weightKg: Number(w.weightKg) }))
    .filter((w) => w.date.startsWith(prefix) && Number.isFinite(w.weightKg) && w.weightKg > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
  const weightDelta =
    weights.length >= 2 ? Math.round((weights[weights.length - 1].weightKg - weights[0].weightKg) * 10) / 10 : undefined;

  const monthSets = input.sets.filter((s) => toKey(s.date).startsWith(prefix));
  const priorSets = input.sets.filter((s) => toKey(s.date) < `${prefix}01`);
  const priorBest = new Map(computePersonalRecords(priorSets).map((r) => [r.exerciseName.trim().toLowerCase(), r.load]));
  const exercises = computePersonalRecords(monthSets).map((r) => {
    const prev = priorBest.get(r.exerciseName.trim().toLowerCase());
    return { ...r, isRecord: prev === undefined || r.load > prev, previousBest: prev };
  });

  const hyd = input.hydration.filter((h) => h.date.startsWith(prefix) && h.consumedMl > 0);
  const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : undefined);

  return {
    year,
    month,
    monthLabel: `${REPORT_MONTHS[month]} ${year}`,
    studentName: input.studentName,
    trainedDays,
    goalDays,
    weights,
    weightDelta,
    exercises,
    hydrationAvgMl: avg(hyd.map((h) => h.consumedMl)),
    hydrationAvgTargetMl: avg(hyd.map((h) => h.targetMl).filter((n) => n > 0)),
    hydrationDays: hyd.length,
    checkins: checkinsInMonth(input.checkins, year, month),
    trainerNote: input.trainerNote?.trim() || undefined,
  };
}

function calendarHtml(data: MonthlyReportData, color: string, today: Date) {
  const weeks = buildMonthGrid(data.year, data.month, data.trainedDays, today);
  const head = ["S", "T", "Q", "Q", "S", "S", "D"].map((d) => `<th>${d}</th>`).join("");
  const rows = weeks
    .map(
      (w) =>
        `<tr>${w.days
          .map((d) =>
            !d.inMonth
              ? `<td></td>`
              : d.trained
              ? `<td><span class="day on" style="background:${color}">${d.day}</span></td>`
              : `<td><span class="day">${d.day}</span></td>`
          )
          .join("")}</tr>`
    )
    .join("");
  return `<table class="cal"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>`;
}

function weightChart(points: ReportWeightPoint[], color: string) {
  if (points.length < 2) return "";
  const w = 680;
  const h = 110;
  const p = 8;
  const vals = points.map((x) => x.weightKg);
  const min = Math.min(...vals);
  const span = Math.max(...vals) - min || 1;
  const xy = points.map((pt, i) => [p + (i * (w - 2 * p)) / (points.length - 1), h - p - ((pt.weightKg - min) * (h - 2 * p)) / span]);
  const line = xy.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const dots = xy.map(([x, y]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.5" fill="${color}"/>`).join("");
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" style="display:block;max-height:${h}px"><polyline points="${line}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round"/>${dots}</svg>`;
}

const scale = (n: number) => `${n}/5`;

/** HTML A4 do relatório. Todo texto vindo de usuário passa por escapeHtml; cor e logo são validados. */
export function buildMonthlyReportHtml(data: MonthlyReportData, branding: ReportBranding, today = new Date()): string {
  const color = safeColor(branding.primaryColor);
  const business = escapeHtml(branding.businessName || "DragonCorp");
  const trainer = escapeHtml(branding.displayName || "");
  const cref = escapeHtml(branding.professionalId || "");
  const logo = safeImageUrl(branding.logoUrl);
  const initials = escapeHtml(
    (branding.businessName || "DC").trim().split(/\s+/).map((s) => s[0]).slice(0, 2).join("").toUpperCase()
  );
  const pct = data.goalDays ? Math.min(100, Math.round((data.trainedDays.length / data.goalDays) * 100)) : 0;
  const lastW = data.weights[data.weights.length - 1];

  const weightBlock = data.weights.length
    ? `<div class="kpis"><div><b>${fmtNum(data.weights[0].weightKg)} kg</b><span>início (${shortDate(data.weights[0].date)})</span></div>
<div><b>${fmtNum(lastW.weightKg)} kg</b><span>fim (${shortDate(lastW.date)})</span></div>
${data.weightDelta !== undefined ? `<div><b>${data.weightDelta > 0 ? "+" : ""}${fmtNum(data.weightDelta)} kg</b><span>variação</span></div>` : ""}</div>
${weightChart(data.weights, color)}`
    : `<p class="muted">Sem pesagens registradas no mês.</p>`;

  const exercisesBlock = data.exercises.length
    ? `<table class="list"><thead><tr><th>Exercício</th><th>Melhor carga</th><th>Data</th><th></th></tr></thead><tbody>${data.exercises
        .map(
          (e) =>
            `<tr><td>${escapeHtml(e.exerciseName)}</td><td>${fmtNum(e.load)} ${escapeHtml(e.unit)}</td><td>${shortDate(e.date)}</td><td>${
              e.isRecord ? `<span class="tag" style="color:${color};border-color:${color}">Recorde</span>` : ""
            }</td></tr>`
        )
        .join("")}</tbody></table>`
    : `<p class="muted">Sem cargas registradas no mês.</p>`;

  const hydrationBlock =
    data.hydrationAvgMl !== undefined
      ? `<div class="kpis"><div><b>${fmtNum(data.hydrationAvgMl / 1000, 1)} L</b><span>média diária</span></div>${
          data.hydrationAvgTargetMl ? `<div><b>${fmtNum(data.hydrationAvgTargetMl / 1000, 1)} L</b><span>meta média</span></div>` : ""
        }<div><b>${data.hydrationDays}</b><span>dias registrados</span></div></div>`
      : `<p class="muted">Sem registros de hidratação no mês.</p>`;

  const checkinsBlock = data.checkins.length
    ? `<table class="list"><thead><tr><th>Semana</th><th>Sono</th><th>Energia</th><th>Estresse</th><th>Dieta</th><th>Treino</th><th>Dor</th></tr></thead><tbody>${data.checkins
        .map(
          (c) =>
            `<tr><td>${escapeHtml(weekRangeLabel(c.weekKey))}</td><td>${scale(c.sleep)}</td><td>${scale(c.energy)}</td><td>${scale(
              c.stress
            )}</td><td>${scale(c.diet)}</td><td>${scale(c.training)}</td><td>${
              c.pain?.has ? `${escapeHtml(c.pain.location || "sim")} ${c.pain.intensity ?? 0}/10` : "não"
            }</td></tr>${c.comment ? `<tr class="sub"><td colspan="7">“${escapeHtml(c.comment)}”</td></tr>` : ""}`
        )
        .join("")}</tbody></table>`
    : `<p class="muted">Nenhum check-in semanal no mês.</p>`;

  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>Relatório ${escapeHtml(data.monthLabel)} · ${escapeHtml(data.studentName)}</title>
<style>
@page{size:A4;margin:16mm}
*{box-sizing:border-box}
body{font-family:-apple-system,"Helvetica Neue",Arial,sans-serif;color:#141414;margin:0;padding:8px;font-size:12.5px;line-height:1.45}
.top{display:flex;align-items:center;gap:14px;padding-bottom:14px;border-bottom:3px solid ${color}}
.logo{width:48px;height:48px;border-radius:14px;object-fit:cover}
.mono{width:48px;height:48px;border-radius:14px;background:${color};color:#fff;font-weight:800;font-size:18px;display:flex;align-items:center;justify-content:center}
.top h1{margin:0;font-size:18px}.top p{margin:2px 0 0;color:#555}
.title{margin:18px 0 4px;font-size:22px;font-weight:800}
.sub-title{color:#555;margin:0 0 14px}
.card{border:1px solid #e5e5e5;border-radius:18px;padding:14px 16px;margin-bottom:12px;page-break-inside:avoid}
.card h2{font-size:13px;letter-spacing:.06em;text-transform:uppercase;margin:0 0 10px;color:${color}}
.row{display:flex;gap:16px;align-items:flex-start;flex-wrap:wrap}
.kpis{display:flex;gap:20px;flex-wrap:wrap;margin-bottom:8px}.kpis b{display:block;font-size:18px}.kpis span{color:#666;font-size:11px}
.bar{height:8px;border-radius:999px;background:#eee;overflow:hidden;margin:6px 0 4px}.bar i{display:block;height:100%;background:${color}}
.cal{border-collapse:collapse}.cal th{font-size:10px;color:#888;font-weight:600;padding:2px}
.cal td{padding:2px;text-align:center}.day{display:inline-block;width:24px;height:24px;line-height:24px;border-radius:999px;font-size:11px;color:#333}
.day.on{color:#fff;font-weight:700}
.list{width:100%;border-collapse:collapse}.list th{text-align:left;font-size:10.5px;color:#777;font-weight:600;border-bottom:1px solid #eee;padding:5px 4px}
.list td{padding:6px 4px;border-bottom:1px solid #f2f2f2;vertical-align:top}.list tr.sub td{color:#555;font-style:italic;padding-top:0}
.tag{border:1px solid;border-radius:999px;padding:1px 8px;font-size:10px;font-weight:700}
.muted{color:#888;margin:0}
.note{white-space:pre-wrap;margin:0}
.foot{margin-top:18px;color:#888;font-size:10.5px;text-align:center}
</style></head><body>
<div class="top">${logo ? `<img class="logo" src="${escapeHtml(logo)}" alt=""/>` : `<div class="mono">${initials}</div>`}
<div><h1>${business}</h1><p>${trainer}${trainer && cref ? " · " : ""}${cref}</p></div></div>
<div class="title">Relatório mensal · ${escapeHtml(data.monthLabel)}</div>
<p class="sub-title">Aluno(a): <b>${escapeHtml(data.studentName)}</b></p>
<div class="card"><h2>Frequência</h2><div class="row"><div style="flex:1;min-width:160px">
<div class="kpis"><div><b>${data.trainedDays.length} / ${data.goalDays}</b><span>dias treinados / meta</span></div><div><b>${pct}%</b><span>da meta</span></div></div>
<div class="bar"><i style="width:${pct}%"></i></div></div><div>${calendarHtml(data, color, today)}</div></div></div>
<div class="card"><h2>Evolução de peso</h2>${weightBlock}</div>
<div class="card"><h2>Cargas e recordes</h2>${exercisesBlock}</div>
<div class="card"><h2>Hidratação</h2>${hydrationBlock}</div>
<div class="card"><h2>Check-ins semanais</h2>${checkinsBlock}</div>
${data.trainerNote ? `<div class="card"><h2>Observação do personal</h2><p class="note">${escapeHtml(data.trainerNote)}</p></div>` : ""}
<div class="foot">Gerado em ${pad(today.getDate())}/${pad(today.getMonth() + 1)}/${today.getFullYear()} · ${business}</div>
</body></html>`;
}
