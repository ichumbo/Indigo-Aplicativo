import type { ChatMessage } from "@/services/chat-store";

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

function dayKey(d: Date) {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

export function formatDayLabel(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (dayKey(d) === dayKey(now)) return "Hoje";
  if (dayKey(d) === dayKey(yesterday)) return "Ontem";
  const base = `${d.getDate()} de ${MONTHS[d.getMonth()]}`;
  return d.getFullYear() === now.getFullYear() ? base : `${base} de ${d.getFullYear()}`;
}

export function formatClock(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** Hora curta para lista: hh:mm hoje, "Ontem", ou "12 de dez". */
export function formatListTime(iso?: string) {
  if (!iso) return "";
  const label = formatDayLabel(iso);
  return label === "Hoje" ? formatClock(iso) : label;
}

export type ChatRow =
  | { kind: "day"; id: string; label: string }
  | { kind: "msg"; id: string; message: ChatMessage; isFirstInGroup: boolean; isLastInGroup: boolean };

const GROUP_GAP_MS = 5 * 60 * 1000;

/** Insere separadores de dia e marca início/fim de grupos do mesmo autor. */
export function buildChatRows(messages: ChatMessage[]): ChatRow[] {
  const rows: ChatRow[] = [];
  let lastDay = "";
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i];
    const d = new Date(m.createdAt);
    const k = dayKey(d);
    if (k !== lastDay) {
      rows.push({ kind: "day", id: `day-${k}`, label: formatDayLabel(m.createdAt) });
      lastDay = k;
    }
    const prev = messages[i - 1];
    const next = messages[i + 1];
    const sameAsPrev =
      !!prev &&
      prev.senderId === m.senderId &&
      dayKey(new Date(prev.createdAt)) === k &&
      d.getTime() - new Date(prev.createdAt).getTime() < GROUP_GAP_MS;
    const sameAsNext =
      !!next &&
      next.senderId === m.senderId &&
      dayKey(new Date(next.createdAt)) === k &&
      new Date(next.createdAt).getTime() - d.getTime() < GROUP_GAP_MS;
    rows.push({ kind: "msg", id: m.id, message: m, isFirstInGroup: !sameAsPrev, isLastInGroup: !sameAsNext });
  }
  return rows;
}
