/**
 * Histórico genérico de desfazer/refazer (sem dependências, testável em node).
 * - Ações com a mesma `group` dentro de COALESCE_MS viram um só passo (digitação contínua).
 * - Ações que não mudam o estado (mesma referência) não entram no histórico.
 * - `reset` troca o estado e zera o histórico (carga inicial); `mapAll` aplica uma correção
 *   a todos os snapshots sem criar passo (ex.: ids devolvidos pelo servidor).
 */
export interface History<T> {
  past: T[];
  present: T;
  future: T[];
  /** Grupo e horário da última ação registrada, para agrupar digitação. */
  lastGroup: string | null;
  lastAt: number;
}

export type HistoryAction<T, A> =
  | { type: 'do'; action: A; group: string | null; at: number }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'reset'; present: T }
  | { type: 'mapAll'; fn: (s: T) => T }
  | { type: 'breakGroup' };

export const HISTORY_LIMIT = 100;
export const COALESCE_MS = 1000;

export function initHistory<T>(present: T): History<T> {
  return { past: [], present, future: [], lastGroup: null, lastAt: 0 };
}

export function createHistoryReducer<T, A>(inner: (s: T, a: A) => T, limit = HISTORY_LIMIT, coalesceMs = COALESCE_MS) {
  return function historyReducer(h: History<T>, a: HistoryAction<T, A>): History<T> {
    switch (a.type) {
      case 'do': {
        const next = inner(h.present, a.action);
        if (next === h.present) return h;
        const coalesce = a.group !== null && a.group === h.lastGroup && a.at - h.lastAt <= coalesceMs && h.past.length > 0;
        const past = coalesce ? h.past : [...h.past, h.present].slice(-limit);
        return { past, present: next, future: [], lastGroup: a.group, lastAt: a.at };
      }
      case 'undo': {
        if (h.past.length === 0) return h;
        const prev = h.past[h.past.length - 1];
        return { past: h.past.slice(0, -1), present: prev, future: [h.present, ...h.future], lastGroup: null, lastAt: 0 };
      }
      case 'redo': {
        if (h.future.length === 0) return h;
        const [next, ...rest] = h.future;
        return { past: [...h.past, h.present], present: next, future: rest, lastGroup: null, lastAt: 0 };
      }
      case 'reset':
        return initHistory(a.present);
      case 'mapAll':
        return { ...h, past: h.past.map(a.fn), present: a.fn(h.present), future: h.future.map(a.fn) };
      case 'breakGroup':
        return h.lastGroup === null ? h : { ...h, lastGroup: null };
      default:
        return h;
    }
  };
}
