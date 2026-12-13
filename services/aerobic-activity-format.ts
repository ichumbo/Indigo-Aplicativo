/**
 * Texto da "Minha atividade" aeróbia no formato usado pelos personais no dia a dia:
 *
 *   Segunda - Bloco 1: 3x2 minutos ativos a 10.5 km/h e 1 minuto pausa ativa a 5 km/h
 *   <Descanse 2 minutos>
 *   Bloco 2: 9 minutos contínuos a 9.5 km/h
 *   Volta calma: 2 a 3 minutos a 3.5 - 4km/h
 *
 *   Duração: 22 a 23 minutos
 *
 * Funções puras: a tela, o PDF e o "copiar para WhatsApp" usam o mesmo resultado.
 * O aquecimento não entra na duração (igual à planilha dos personais).
 */
import type { AerobicBlockInput } from "./aerobic-protocol-ai-service";
import type { AerobicDayPrescription } from "./aerobic-protocol-store";
import type { DayProtocolPrescription } from "./conconi-protocol-service";

export type ActivitySegmentKind = "day" | "block" | "rest" | "calm" | "duration" | "speed" | "text";
export type ActivitySegment = { kind: ActivitySegmentKind; text: string };
export type ActivityLine = ActivitySegment[];
export type ActivityDay = { dayOfWeek: string; lines: ActivityLine[]; minMinutes: number; maxMinutes: number };

export const DEFAULT_COOLDOWN_TEXT = "2 a 3 minutos a 3.5 - 4km/h";

export function formatSpeed(kmh?: number): string {
  if (kmh === undefined || kmh === null || !Number.isFinite(kmh)) return "";
  const rounded = Math.round(kmh * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(1)} km/h`;
}

export function formatDuration(seconds?: number): string {
  const s = Math.max(0, Math.round(seconds || 0));
  if (s < 60) return `${s} segundos`;
  if (s % 60 !== 0) {
    const m = Math.floor(s / 60);
    return `${m} ${m === 1 ? "minuto" : "minutos"} e ${s % 60} segundos`;
  }
  const m = s / 60;
  return `${m} ${m === 1 ? "minuto" : "minutos"}`;
}

/** "2 a 3 minutos" no texto da volta à calma vira [2, 3]; sem faixa usa os minutos informados. */
export function parseMinuteRange(text: string | undefined, fallbackMinutes: number): [number, number] {
  const match = (text || "").match(/(\d+(?:[.,]\d+)?)\s*(?:a|-|–|até)\s*(\d+(?:[.,]\d+)?)\s*min/i);
  if (match) {
    const a = Number(match[1].replace(",", "."));
    const b = Number(match[2].replace(",", "."));
    return [Math.min(a, b), Math.max(a, b)];
  }
  const single = (text || "").match(/(\d+(?:[.,]\d+)?)\s*min/i);
  if (single) {
    const v = Number(single[1].replace(",", "."));
    return [v, v];
  }
  return [fallbackMinutes, fallbackMinutes];
}

function blockSeconds(b: AerobicBlockInput): number {
  if (b.blockType === "interval") {
    const reps = Math.max(1, b.reps || 1);
    const restReps = b.includeRestAfterLastRep === false ? reps - 1 : reps;
    return reps * (b.workDurationSeconds || 0) + restReps * (b.restDurationSeconds || 0);
  }
  if (b.blockType === "interblock_rest") return b.restDurationSeconds || b.durationSeconds || 0;
  return b.durationSeconds || b.workDurationSeconds || 0;
}

function pushSpeed(line: ActivityLine, prefix: string, kmh?: number) {
  const speed = formatSpeed(kmh);
  if (!speed) return;
  line.push({ kind: "text", text: prefix });
  line.push({ kind: "speed", text: speed });
}

function intervalSegments(b: AerobicBlockInput, compact: boolean): ActivityLine {
  const reps = Math.max(1, b.reps || 1);
  const work = formatDuration(b.workDurationSeconds);
  const active = /^1 minuto$/.test(work) ? "ativo" : "ativos";
  const line: ActivityLine = [{ kind: "text", text: `${reps}x${compact ? "" : " "}${work} ${active}` }];
  pushSpeed(line, " a ", b.workSpeedKmh);
  if (b.restDurationSeconds) {
    const kind = b.restType === "passive" ? "pausa passiva" : "pausa ativa";
    line.push({ kind: "text", text: ` e ${formatDuration(b.restDurationSeconds)} ${kind}` });
    pushSpeed(line, " a ", b.restSpeedKmh);
  }
  return line;
}

export function formatAerobicDay(day: AerobicDayPrescription): ActivityDay {
  const work = day.blocks.filter((b) => b.blockType === "interval" || b.blockType === "continuous");
  const numbered = work.length > 1;
  const lines: ActivityLine[] = [];
  let blockNumber = 0;
  let seconds = 0;

  day.blocks.forEach((b) => {
    if (b.blockType === "warmup" || b.blockType === "cooldown") return;
    seconds += blockSeconds(b);
    if (b.blockType === "interblock_rest") {
      lines.push([{ kind: "rest", text: `<Descanse ${formatDuration(blockSeconds(b))}>` }]);
      return;
    }
    blockNumber += 1;
    const line: ActivityLine = [];
    if (numbered) line.push({ kind: "block", text: `Bloco ${blockNumber}` }, { kind: "text", text: ": " });
    if (b.blockType === "interval") line.push(...intervalSegments(b, numbered));
    else {
      line.push({ kind: "text", text: `${formatDuration(blockSeconds(b))} contínuos` });
      pushSpeed(line, " a ", b.workSpeedKmh);
    }
    lines.push(line);
  });

  let [calmMin, calmMax] = [0, 0];
  if ((day.cooldownMinutes || 0) > 0 || day.cooldownText) {
    const calmText = day.cooldownText?.trim() || DEFAULT_COOLDOWN_TEXT;
    [calmMin, calmMax] = parseMinuteRange(calmText, day.cooldownMinutes || 0);
    lines.push([{ kind: "calm", text: "Volta calma" }, { kind: "text", text: `: ${calmText.replace(/\.$/, "")}` }]);
  }

  // o dia vai na frente da primeira linha: "Segunda - Bloco 1: ..."
  lines[0] = [{ kind: "day", text: day.dayOfWeek }, { kind: "text", text: " - " }, ...(lines[0] || [])];

  const base = seconds / 60;
  return {
    dayOfWeek: day.dayOfWeek,
    lines,
    minMinutes: Math.round(base + calmMin),
    maxMinutes: Math.round(base + calmMax),
  };
}

export function durationLabel(day: ActivityDay): string {
  return day.minMinutes === day.maxMinutes
    ? `${day.minMinutes} minutos`
    : `${day.minMinutes} a ${day.maxMinutes} minutos`;
}

/** Converte o dia do protocolo Conconi (campos simples) para blocos, na ordem tiros -> descanso -> contínuo. */
export function conconiDayToPrescription(dp: DayProtocolPrescription, warmupText?: string): AerobicDayPrescription {
  const blocks: AerobicBlockInput[] = [];
  const hasIntervals = (dp.intervalsCount || 0) > 0;
  const hasContinuous = (dp.continuousMinutes || 0) > 0;
  if (hasIntervals) {
    blocks.push({
      id: `blk-${dp.id}-1`,
      blockType: "interval",
      name: "Intervalado",
      reps: dp.intervalsCount,
      workDurationSeconds: Math.round((dp.activeDurationMinutes || 1) * 60),
      workSpeedKmh: dp.activeSpeedKmh,
      restDurationSeconds: Math.round((dp.pauseDurationMinutes || 0) * 60),
      restSpeedKmh: dp.pauseSpeedKmh,
      restType: "active",
      includeRestAfterLastRep: true,
    });
  }
  const between = dp.restBetweenBlocksMinutes ?? 2;
  if (hasIntervals && hasContinuous && between > 0) {
    const s = Math.round(between * 60);
    blocks.push({ id: `blk-${dp.id}-r`, blockType: "interblock_rest", name: "Descanso", restDurationSeconds: s, durationSeconds: s });
  }
  if (hasContinuous || !hasIntervals) {
    const minutes = dp.continuousMinutes || dp.totalVolumeMinutes || 0;
    blocks.push({
      id: `blk-${dp.id}-2`,
      blockType: "continuous",
      name: "Contínuo",
      durationSeconds: Math.round(minutes * 60),
      workDurationSeconds: Math.round(minutes * 60),
      workSpeedKmh: dp.continuousSpeedKmh,
    });
  }
  // sem texto informado: volta calma só depois de contínuo (como na planilha); "" desliga
  const cooldownText =
    dp.cooldownText === "" ? undefined : dp.cooldownText || (hasContinuous ? DEFAULT_COOLDOWN_TEXT : undefined);
  return {
    id: dp.id,
    dayOfWeek: dp.dayOfWeek,
    sessionTitle: `Treino de ${dp.dayOfWeek}`,
    prescriptionMode: "speed",
    warmupMinutes: 5,
    warmupText: warmupText || "5 min aquecimento esteira",
    blocks,
    cooldownMinutes: cooldownText ? parseMinuteRange(cooldownText, 3)[1] : 0,
    cooldownText,
    totalDurationMinutes: dp.totalVolumeMinutes,
    notes: dp.description,
  };
}

/** Texto puro para copiar no WhatsApp, com uma linha em branco antes de cada "Duração". */
export function activityToPlainText(days: ActivityDay[]): string {
  return days
    .map((d) => [...d.lines.map((l) => l.map((s) => s.text).join("")), "", `Duração: ${durationLabel(d)}`].join("\n"))
    .join("\n\n");
}
