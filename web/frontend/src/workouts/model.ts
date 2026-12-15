/** Modelo do editor de treinos e conversão de/para a API (/workouts e /workout-templates). */

export type SessionStatus = 'liberado' | 'bloqueado' | 'rascunho';

export interface EditorSet {
  key: string;
  reps: string;
  load: string;
  rest: string;
  rpe: string;
}

export interface EditorExercise {
  key: string;
  name: string;
  muscleGroup: string;
  catalogId: string | null;
  comboId: string | null;
  tempo: string;
  observation: string;
  sets: EditorSet[];
}

export interface EditorDay {
  key: string;
  id: string | null;
  name: string;
  status: SessionStatus;
  exercises: EditorExercise[];
}

export interface ApiSet {
  setNumber?: number;
  reps?: string | number;
  load?: string | number;
  restSeconds?: number | string;
  rpe?: string | number;
}

export interface ApiExercise {
  name: string;
  exerciseCatalogId?: string | null;
  muscleGroup?: string;
  combinationId?: string | null;
  combinationLabel?: string | null;
  plannedSets?: number;
  plannedSetDetails?: ApiSet[] | null;
  plannedReps?: number | null;
  plannedLoad?: number | null;
  restSeconds?: number | null;
  tempo?: string | null;
  observation?: string | null;
}

export interface ApiSession {
  id?: string;
  name: string;
  identifier?: string | null;
  status?: SessionStatus;
  exercises: ApiExercise[];
}

/** Formato cru de /workouts (snake_case, relações do Eloquent). */
export interface RawPrescription {
  id: string;
  name: string;
  exercise_catalog_id?: string | null;
  muscle_group?: string;
  combination_id?: string | null;
  planned_sets?: number;
  planned_set_details?: ApiSet[] | null;
  planned_reps?: number | null;
  planned_load?: number | string | null;
  rest_seconds?: number | null;
  tempo?: string | null;
  observation?: string | null;
}

export interface RawVersion {
  id: string;
  name: string;
  identifier?: string | null;
  order?: number;
  exercises?: RawPrescription[];
}

export interface RawSession {
  id: string;
  status: string;
  active_version_id?: string | null;
  versions?: RawVersion[];
}

export interface RawPlan {
  id: string;
  student_id: string;
  name: string;
  objective?: string;
  status: string;
  valid_until?: string | null;
  start_at?: string | null;
  notes?: string | null;
  frequency_per_week?: number;
  created_at?: string;
  updated_at?: string;
  sessions?: RawSession[];
  student?: { id: string; full_name: string; avatar?: string | null } | null;
}

export interface WorkoutTemplate {
  id: string;
  name: string;
  objective?: string | null;
  level?: string | null;
  frequency_per_week?: number;
  duration_days?: number;
  notes?: string | null;
  sessions: ApiSession[];
  times_applied?: number;
  updated_at?: string;
}

let seq = 0;
export const uid = (p = 'k') => `${p}-${Date.now().toString(36)}-${(++seq).toString(36)}`;

export const newSet = (from?: Partial<EditorSet>): EditorSet => ({ reps: '10', load: '', rest: '60', rpe: '', ...from, key: uid('s') });

export function newExercise(name: string, muscleGroup: string, catalogId: string | null = null): EditorExercise {
  return { key: uid('e'), name, muscleGroup: muscleGroup || 'Geral', catalogId, comboId: null, tempo: '', observation: '', sets: [newSet(), newSet(), newSet()] };
}

export const dayLetter = (i: number) => String.fromCharCode(65 + (i % 26));

export function newDay(index: number): EditorDay {
  return { key: uid('d'), id: null, name: `Treino ${dayLetter(index)}`, status: 'liberado', exercises: [] };
}

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v));

function toEditorExercise(e: ApiExercise): EditorExercise {
  const details = Array.isArray(e.plannedSetDetails) && e.plannedSetDetails.length > 0 ? e.plannedSetDetails : null;
  const count = details ? details.length : Math.max(1, e.plannedSets ?? 3);
  const sets: EditorSet[] = Array.from({ length: count }, (_, i) => {
    const d = details?.[i];
    return {
      key: uid('s'),
      reps: str(d?.reps ?? e.plannedReps ?? 10),
      load: str(d?.load ?? e.plannedLoad ?? ''),
      rest: str(d?.restSeconds ?? e.restSeconds ?? 60),
      rpe: str(d?.rpe ?? ''),
    };
  });
  return {
    key: uid('e'),
    name: e.name,
    muscleGroup: e.muscleGroup || 'Geral',
    catalogId: e.exerciseCatalogId ?? null,
    comboId: e.combinationId ?? null,
    tempo: e.tempo ?? '',
    observation: e.observation ?? '',
    sets,
  };
}

export function daysFromStructure(sessions: ApiSession[]): EditorDay[] {
  return sessions.map((s, i) => ({
    key: uid('d'),
    id: s.id ?? null,
    name: s.name || `Treino ${dayLetter(i)}`,
    status: s.status ?? 'liberado',
    exercises: (s.exercises ?? []).map(toEditorExercise),
  }));
}

export function activeVersion(s: RawSession): RawVersion | undefined {
  return s.versions?.find((v) => v.id === s.active_version_id) ?? s.versions?.[0];
}

export function orderedSessions(plan: RawPlan): RawSession[] {
  return (plan.sessions ?? []).toSorted((a, b) => (activeVersion(a)?.order ?? 0) - (activeVersion(b)?.order ?? 0));
}

export function sessionName(s: RawSession, i: number) {
  return activeVersion(s)?.name || `Treino ${dayLetter(i)}`;
}

export function sessionExerciseCount(s: RawSession) {
  return activeVersion(s)?.exercises?.length ?? 0;
}

export function daysFromPlan(plan: RawPlan): EditorDay[] {
  return orderedSessions(plan).map((s, i) => {
    const v = activeVersion(s);
    return {
      key: uid('d'),
      id: s.id,
      name: v?.name || `Treino ${dayLetter(i)}`,
      status: (['liberado', 'bloqueado', 'rascunho'].includes(s.status) ? s.status : 'liberado') as SessionStatus,
      exercises: (v?.exercises ?? []).map((p) =>
        toEditorExercise({
          name: p.name,
          exerciseCatalogId: p.exercise_catalog_id,
          muscleGroup: p.muscle_group,
          combinationId: p.combination_id,
          plannedSets: p.planned_sets,
          plannedSetDetails: p.planned_set_details,
          plannedReps: p.planned_reps,
          plannedLoad: p.planned_load === null || p.planned_load === undefined ? null : Number(p.planned_load),
          restSeconds: p.rest_seconds,
          tempo: p.tempo,
          observation: p.observation,
        }),
      ),
    };
  });
}

const num = (v: string) => {
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) && String(v).trim() !== '' ? n : null;
};

/** Rótulo do superset pelo tamanho do grupo. */
export function comboLabel(size: number) {
  return size <= 2 ? 'Bi-set' : size === 3 ? 'Tri-set' : 'Circuito';
}

export function toApiSessions(days: EditorDay[], withIds: boolean): ApiSession[] {
  return days.map((d, i) => {
    const groupSize = new Map<string, number>();
    for (const e of d.exercises) if (e.comboId) groupSize.set(e.comboId, (groupSize.get(e.comboId) ?? 0) + 1);
    return {
      ...(withIds && d.id ? { id: d.id } : {}),
      name: d.name.trim() || `Treino ${dayLetter(i)}`,
      identifier: `Treino ${dayLetter(i)}`,
      ...(withIds ? { status: d.status } : {}),
      exercises: d.exercises.map((e) => {
        const first = e.sets[0];
        const solo = !e.comboId || (groupSize.get(e.comboId) ?? 0) < 2;
        return {
          name: e.name,
          exerciseCatalogId: e.catalogId,
          muscleGroup: e.muscleGroup || 'Geral',
          combinationId: solo ? null : e.comboId,
          combinationLabel: solo ? null : comboLabel(groupSize.get(e.comboId!) ?? 2),
          plannedSets: Math.max(1, e.sets.length),
          plannedSetDetails: e.sets.map((s, n) => ({ setNumber: n + 1, reps: s.reps, load: s.load, restSeconds: num(s.rest) ?? 60, rpe: s.rpe })),
          plannedReps: first ? Math.round(num(first.reps) ?? 10) : 10,
          plannedLoad: first ? num(first.load) : null,
          restSeconds: first ? Math.round(num(first.rest) ?? 60) : 60,
          tempo: e.tempo || null,
          observation: e.observation || null,
        };
      }),
    };
  });
}

/** Problemas que impedem salvar (backend exige ≥1 exercício por dia). */
export function validateDays(days: EditorDay[]): string | null {
  if (days.length === 0) return 'Adicione pelo menos um dia de treino.';
  const empty = days.findIndex((d) => d.exercises.length === 0);
  if (empty >= 0) return `${days[empty].name || `Dia ${empty + 1}`} está sem exercícios.`;
  return null;
}

export const addDaysIso = (days: number, from = new Date()) => {
  const d = new Date(from);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};

export function daysUntil(iso: string | null | undefined, now = Date.now()) {
  if (!iso) return null;
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  return Math.round((new Date(`${iso.slice(0, 10)}T00:00:00`).getTime() - today.getTime()) / 86400000);
}

/** Exercícios do plano na ordem dos dias (para miniaturas). */
export function planExercises(plan: RawPlan): { name: string; group: string | null }[] {
  return orderedSessions(plan).flatMap((s) => (activeVersion(s)?.exercises ?? []).map((e) => ({ name: e.name, group: e.muscle_group ?? null })));
}

export function templateExercises(t: WorkoutTemplate): { name: string; group: string | null }[] {
  return (t.sessions ?? []).flatMap((s) => (s.exercises ?? []).map((e) => ({ name: e.name, group: e.muscleGroup ?? null })));
}
