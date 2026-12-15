import { comboLabel, newDay, newExercise, newSet, uid, type EditorDay, type EditorExercise, type EditorSet, type SessionStatus } from './model';
import { createHistoryReducer, type HistoryAction } from './history';

export type EditorAction =
  | { type: 'replace'; days: EditorDay[] }
  | { type: 'addDay' }
  | { type: 'duplicateDay'; day: string }
  | { type: 'removeDay'; day: string }
  | { type: 'renameDay'; day: string; name: string }
  | { type: 'dayStatus'; day: string; status: SessionStatus }
  | { type: 'addExercise'; day: string; name: string; muscleGroup: string; catalogId: string | null; index?: number }
  | { type: 'updateExercise'; day: string; ex: string; patch: Partial<Pick<EditorExercise, 'name' | 'tempo' | 'observation'>> }
  | { type: 'removeExercise'; day: string; ex: string }
  | { type: 'duplicateExercise'; day: string; ex: string }
  | { type: 'moveExercise'; day: string; ex: string; to: number }
  | { type: 'toggleSuperset'; day: string; ex: string }
  | { type: 'addSet'; day: string; ex: string; after?: number; key?: string }
  | { type: 'updateSet'; day: string; ex: string; set: string; field: keyof Omit<EditorSet, 'key'>; value: string }
  | { type: 'removeSet'; day: string; ex: string; set: string }
  | { type: 'fillSets'; day: string; ex: string };

const mapDay = (days: EditorDay[], key: string, fn: (d: EditorDay) => EditorDay) => days.map((d) => (d.key === key ? fn(d) : d));
const mapEx = (d: EditorDay, key: string, fn: (e: EditorExercise) => EditorExercise): EditorDay => ({
  ...d,
  exercises: d.exercises.map((e) => (e.key === key ? fn(e) : e)),
});

/** Remove comboIds órfãos (grupo com 1 só exercício ou não contíguo). */
function normalizeCombos(exs: EditorExercise[]): EditorExercise[] {
  return exs.map((e, i) => {
    if (!e.comboId) return e;
    const prev = exs[i - 1]?.comboId === e.comboId;
    const next = exs[i + 1]?.comboId === e.comboId;
    return prev || next ? e : { ...e, comboId: null };
  });
}

const cloneExercise = (e: EditorExercise): EditorExercise => ({ ...e, key: uid('e'), sets: e.sets.map((s) => ({ ...s, key: uid('s') })) });

export function editorReducer(days: EditorDay[], a: EditorAction): EditorDay[] {
  switch (a.type) {
    case 'replace':
      return a.days;
    case 'addDay':
      return [...days, newDay(days.length)];
    case 'duplicateDay': {
      const i = days.findIndex((d) => d.key === a.day);
      if (i < 0) return days;
      const src = days[i];
      const comboMap = new Map<string, string>();
      const copy: EditorDay = {
        key: uid('d'),
        id: null,
        name: `${src.name} (cópia)`,
        status: src.status,
        exercises: src.exercises.map((e) => {
          const c = cloneExercise(e);
          if (e.comboId) {
            if (!comboMap.has(e.comboId)) comboMap.set(e.comboId, uid('c'));
            c.comboId = comboMap.get(e.comboId)!;
          }
          return c;
        }),
      };
      return [...days.slice(0, i + 1), copy, ...days.slice(i + 1)];
    }
    case 'removeDay':
      return days.filter((d) => d.key !== a.day);
    case 'renameDay':
      return mapDay(days, a.day, (d) => ({ ...d, name: a.name }));
    case 'dayStatus':
      return mapDay(days, a.day, (d) => ({ ...d, status: a.status }));
    case 'addExercise':
      return mapDay(days, a.day, (d) => {
        const ex = newExercise(a.name, a.muscleGroup, a.catalogId);
        const at = a.index === undefined ? d.exercises.length : Math.max(0, Math.min(d.exercises.length, a.index));
        return { ...d, exercises: normalizeCombos([...d.exercises.slice(0, at), ex, ...d.exercises.slice(at)]) };
      });
    case 'updateExercise':
      return mapDay(days, a.day, (d) => mapEx(d, a.ex, (e) => ({ ...e, ...a.patch })));
    case 'removeExercise':
      return mapDay(days, a.day, (d) => ({ ...d, exercises: normalizeCombos(d.exercises.filter((e) => e.key !== a.ex)) }));
    case 'duplicateExercise':
      return mapDay(days, a.day, (d) => {
        const i = d.exercises.findIndex((e) => e.key === a.ex);
        if (i < 0) return d;
        // a cópia entra logo depois do original: se ele está num superset, a cópia passa a fazer parte dele
        const c = cloneExercise(d.exercises[i]);
        return { ...d, exercises: normalizeCombos([...d.exercises.slice(0, i + 1), c, ...d.exercises.slice(i + 1)]) };
      });
    case 'moveExercise':
      return mapDay(days, a.day, (d) => {
        const from = d.exercises.findIndex((e) => e.key === a.ex);
        if (from < 0) return d;
        const list = d.exercises.slice();
        const [item] = list.splice(from, 1);
        const to = Math.max(0, Math.min(list.length, a.to > from ? a.to - 1 : a.to));
        list.splice(to, 0, item);
        return { ...d, exercises: normalizeCombos(list) };
      });
    case 'toggleSuperset':
      return mapDay(days, a.day, (d) => {
        const i = d.exercises.findIndex((e) => e.key === a.ex);
        const cur = d.exercises[i];
        const next = d.exercises[i + 1];
        if (!cur || !next) return d;
        const list = d.exercises.slice();
        if (cur.comboId && cur.comboId === next.comboId) {
          // desfaz a ligação entre cur e next: tudo depois de cur ganha novo grupo
          const newId = uid('c');
          for (let j = i + 1; j < list.length && list[j].comboId === cur.comboId; j++) list[j] = { ...list[j], comboId: newId };
        } else {
          const id = cur.comboId ?? next.comboId ?? uid('c');
          const old = next.comboId;
          list[i] = { ...cur, comboId: id };
          for (let j = i + 1; j < list.length && (j === i + 1 || (old && list[j].comboId === old)); j++) list[j] = { ...list[j], comboId: id };
        }
        return { ...d, exercises: normalizeCombos(list) };
      });
    case 'addSet':
      return mapDay(days, a.day, (d) =>
        mapEx(d, a.ex, (e) => {
          const at = a.after === undefined ? e.sets.length - 1 : a.after;
          const base = e.sets[at] ?? e.sets[e.sets.length - 1];
          const s = { ...newSet(base ? { reps: base.reps, load: base.load, rest: base.rest, rpe: base.rpe } : undefined), ...(a.key ? { key: a.key } : null) };
          return { ...e, sets: [...e.sets.slice(0, at + 1), s, ...e.sets.slice(at + 1)] };
        }),
      );
    case 'updateSet':
      return mapDay(days, a.day, (d) => mapEx(d, a.ex, (e) => ({ ...e, sets: e.sets.map((s) => (s.key === a.set ? { ...s, [a.field]: a.value } : s)) })));
    case 'removeSet':
      return mapDay(days, a.day, (d) => mapEx(d, a.ex, (e) => (e.sets.length <= 1 ? e : { ...e, sets: e.sets.filter((s) => s.key !== a.set) })));
    case 'fillSets':
      return mapDay(days, a.day, (d) =>
        mapEx(d, a.ex, (e) => {
          const f = e.sets[0];
          return f ? { ...e, sets: e.sets.map((s) => ({ ...s, reps: f.reps, load: f.load, rest: f.rest, rpe: f.rpe })) } : e;
        }),
      );
    default:
      return days;
  }
}

/** Grupos de superset contíguos: comboId -> {pos, size}. */
export function comboInfo(exs: EditorExercise[]) {
  const out = new Map<string, { pos: number; size: number; label: string }>();
  let i = 0;
  while (i < exs.length) {
    const id = exs[i].comboId;
    let j = i;
    while (id && j + 1 < exs.length && exs[j + 1].comboId === id) j++;
    if (id && j > i) {
      for (let k = i; k <= j; k++) out.set(exs[k].key, { pos: k - i, size: j - i + 1, label: comboLabel(j - i + 1) });
    }
    i = j + 1;
  }
  return out;
}

/** Chave de agrupamento do histórico: digitação contínua no mesmo campo vira um só passo. */
export function historyGroup(a: EditorAction): string | null {
  switch (a.type) {
    case 'updateSet':
      return `set:${a.set}:${a.field}`;
    case 'updateExercise':
      return `ex:${a.ex}:${Object.keys(a.patch).join(',')}`;
    case 'renameDay':
      return `day:${a.day}:name`;
    default:
      return null;
  }
}

export const editorHistoryReducer = createHistoryReducer<EditorDay[], EditorAction>(editorReducer);
export type EditorHistoryAction = HistoryAction<EditorDay[], EditorAction>;
