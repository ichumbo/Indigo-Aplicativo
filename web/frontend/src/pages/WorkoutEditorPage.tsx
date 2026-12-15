import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, CloudOff, Copy, Dumbbell, Keyboard, Library, Loader2, Plus, Redo2, Send, Trash2, Undo2, Users } from 'lucide-react';
import { apiClient } from '../api/client';
import type { Exercise } from '../types';
import { useWorkspace } from '../workspace/WorkspaceContext';
import { useToast } from '../components/ui/Toast';
import { Button } from '../components/ui/Button';
import { buttonClass } from '../components/ui/buttonClass';
import { Drawer, Modal } from '../components/ui/Overlay';
import { EmptyState } from '../components/ui/EmptyState';
import { Loader } from '../components/common/Loader';
import { editorHistoryReducer, comboInfo, historyGroup, type EditorAction } from '../workouts/editorReducer';
import { initHistory } from '../workouts/history';
import { useTouchDrag, type DragPayload, type DropTarget } from '../workouts/useTouchDrag';
import { ExerciseCatalog, CATALOG_MIME, type CatalogPick } from '../workouts/ExerciseCatalog';
import { ExerciseCard, EX_MIME } from '../workouts/ExerciseCard';
import {
  addDaysIso,
  dayLetter,
  daysFromPlan,
  daysFromStructure,
  newDay,
  toApiSessions,
  validateDays,
  type EditorDay,
  type RawPlan,
  type SessionStatus,
  type WorkoutTemplate,
} from '../workouts/model';
import '../styles/workouts.css';
import '../styles/editor-touch.css';

type SaveState = 'idle' | 'dirty' | 'saving' | 'saved' | 'local' | 'error';

interface Meta {
  name: string;
  objective: string;
  studentId: string;
  validUntil: string;
  notes: string;
  durationDays: number;
  status: string;
}

const AUTOSAVE_MS = 1500;
const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const MOD = isMac ? '⌘' : 'Ctrl';

const STATUS_LABEL: Record<SessionStatus, string> = { liberado: 'Liberado', bloqueado: 'Bloqueado', rascunho: 'Rascunho' };

function SaveIndicator({ state, at, live }: { state: SaveState; at: string | null; live: boolean }) {
  const map: Record<SaveState, { icon: ReactNode; text: string }> = {
    idle: { icon: <Check size={14} />, text: 'Sem alterações' },
    dirty: { icon: <span className="we-dot" />, text: live ? 'Alterações não publicadas' : 'Alterado…' },
    saving: { icon: <Loader2 size={14} className="we-spin" />, text: 'Salvando…' },
    saved: { icon: <Check size={14} />, text: at ? `Salvo às ${at}` : 'Salvo' },
    local: { icon: <Check size={14} />, text: at ? `Rascunho local · ${at}` : 'Rascunho local' },
    error: { icon: <CloudOff size={14} />, text: 'Falha ao salvar' },
  };
  const m = map[state];
  return (
    <span className={`we-save we-save--${state}`} role="status" aria-live="polite">
      {m.icon}
      {m.text}
    </span>
  );
}

const nowTime = () => new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

export function WorkoutEditorPage() {
  const { id, templateId } = useParams<{ id?: string; templateId?: string }>();
  const location = useLocation();
  const isTemplate = location.pathname.startsWith('/treinos/modelos');
  const entityId = isTemplate ? templateId : id;
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { students, refresh } = useWorkspace();

  const [hist, dispatchHist] = useReducer(editorHistoryReducer, [] as EditorDay[], initHistory);
  const days = hist.present;
  const canUndo = hist.past.length > 0;
  const canRedo = hist.future.length > 0;
  const [activeDay, setActiveDay] = useState<string | null>(null);
  const [meta, setMeta] = useState<Meta>(() => ({
    name: '',
    objective: 'Hipertrofia',
    studentId: params.get('studentId') ?? '',
    validUntil: addDaysIso(60),
    notes: '',
    durationDays: 60,
    status: 'rascunho',
  }));
  const [catalog, setCatalog] = useState<Exercise[]>([]);
  const [loading, setLoading] = useState(true);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [dragOver, setDragOver] = useState<{ key: string; pos: 'before' | 'after' } | null>(null);

  const editVersion = useRef(0);
  const savedVersion = useRef(0);
  const savingRef = useRef(false);
  const skipLoad = useRef<string | null>(null);
  const focusedEx = useRef<string | null>(null);
  const pendingFocus = useRef<string | null>(null);

  const draftKey = `dc_workout_draft_${isTemplate ? 'tpl' : 'plan'}_${entityId ?? 'new'}`;
  const live = !isTemplate && !!entityId && meta.status === 'ativo';

  const dispatch = useCallback((a: EditorAction) => {
    editVersion.current += 1;
    dispatchHist({ type: 'do', action: a, group: historyGroup(a), at: Date.now() });
    setSaveState('dirty');
  }, []);

  const undo = useCallback(() => {
    editVersion.current += 1;
    dispatchHist({ type: 'undo' });
    setSaveState('dirty');
  }, []);
  const redo = useCallback(() => {
    editVersion.current += 1;
    dispatchHist({ type: 'redo' });
    setSaveState('dirty');
  }, []);

  const patchMeta = useCallback((p: Partial<Meta>) => {
    editVersion.current += 1;
    setMeta((m) => ({ ...m, ...p }));
    setSaveState('dirty');
  }, []);

  // ---------- Carga inicial ----------
  useEffect(() => {
    let cancelled = false;
    apiClient
      .get('/exercises')
      .then((r) => {
        if (!cancelled) setCatalog(r.data?.exercises ?? []);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const initialStudent = params.get('studentId');
  useEffect(() => {
    if (entityId && skipLoad.current === entityId) {
      skipLoad.current = null;
      return;
    }
    let cancelled = false;
    const finish = (d: EditorDay[], m?: Partial<Meta>) => {
      if (cancelled) return;
      dispatchHist({ type: 'reset', present: d });
      setActiveDay(d[0]?.key ?? null);
      if (m) setMeta((cur) => ({ ...cur, ...m }));
      editVersion.current = 0;
      savedVersion.current = 0;
      setLoading(false);
    };
    if (!entityId) {
      const raw = localStorage.getItem(draftKey);
      if (raw) {
        try {
          const draft = JSON.parse(raw) as { days: EditorDay[]; meta: Meta };
          finish(draft.days, { ...draft.meta, studentId: initialStudent ?? draft.meta.studentId });
          setSaveState('local');
          return;
        } catch {
          localStorage.removeItem(draftKey);
        }
      }
      finish([newDay(0)], { name: isTemplate ? 'Novo modelo' : '' });
      setSaveState('idle');
      return;
    }
    const req = isTemplate ? apiClient.get(`/workout-templates/${entityId}`) : apiClient.get(`/workouts/${entityId}`);
    req
      .then((r) => {
        if (isTemplate) {
          const t = r.data.template as WorkoutTemplate;
          finish(daysFromStructure(t.sessions ?? []), { name: t.name, objective: t.objective ?? '', notes: t.notes ?? '', durationDays: t.duration_days ?? 60 });
        } else {
          const p = r.data.workout as RawPlan;
          finish(daysFromPlan(p), {
            name: p.name,
            objective: p.objective ?? '',
            studentId: p.student_id,
            validUntil: (p.valid_until ?? addDaysIso(60)).slice(0, 10),
            notes: p.notes ?? '',
            status: p.status,
          });
        }
        if (!cancelled) setSaveState('idle');
      })
      .catch(() => {
        if (!cancelled) {
          setError(isTemplate ? 'Modelo não encontrado.' : 'Treino não encontrado.');
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [entityId, isTemplate, draftKey, initialStudent]);

  // ---------- Salvamento ----------
  const save = useCallback(
    async (opts: { publish?: boolean; silent?: boolean } = {}) => {
      if (savingRef.current) return false;
      const problem = validateDays(days);
      const fail = (msg: string) => {
        if (!opts.silent) toast.show(msg, 'error');
        return false;
      };
      if (meta.name.trim().length < 3) return fail('Dê um nome ao treino (mín. 3 letras).');
      if (problem) return fail(problem);
      if (!isTemplate && !meta.studentId) return fail('Escolha o aluno.');

      savingRef.current = true;
      const versionAtStart = editVersion.current;
      setSaveState('saving');
      try {
        let newId: string | null = null;
        if (isTemplate) {
          const body = {
            name: meta.name.trim(),
            objective: meta.objective || null,
            notes: meta.notes || null,
            durationDays: meta.durationDays,
            frequencyPerWeek: Math.min(7, days.length),
            sessions: toApiSessions(days, false),
          };
          const res = entityId ? await apiClient.put(`/workout-templates/${entityId}`, body) : await apiClient.post('/workout-templates', body);
          if (!entityId) newId = res.data.template.id;
        } else {
          const status = opts.publish ? 'ativo' : entityId ? meta.status : 'rascunho';
          const body = {
            studentId: meta.studentId,
            name: meta.name.trim(),
            objective: meta.objective || 'Hipertrofia',
            notes: meta.notes || null,
            validUntil: meta.validUntil,
            frequencyPerWeek: Math.min(7, days.length),
            status,
            sessions: toApiSessions(days, true),
          };
          const res = entityId ? await apiClient.put(`/workouts/${entityId}`, body) : await apiClient.post('/workouts', body);
          const plan = res.data.workout as RawPlan;
          const fresh = daysFromPlan(plan);
          // sincroniza ids/status das sessões criadas no servidor sem perder o que foi digitado durante o envio
          // aplica também ao histórico, para desfazer não "perder" ids e duplicar sessões no próximo salvamento
          const byKey = new Map(days.map((d, i) => [d.key, { id: fresh[i]?.id ?? d.id, status: fresh[i]?.status ?? d.status }]));
          dispatchHist({
            type: 'mapAll',
            fn: (snap) => snap.map((d) => {
              const f = byKey.get(d.key);
              return f && (f.id !== d.id || f.status !== d.status) ? { ...d, id: f.id, status: f.status } : d;
            }),
          });
          setMeta((m) => ({ ...m, status: plan.status }));
          if (!entityId) newId = plan.id;
        }
        localStorage.removeItem(draftKey);
        savedVersion.current = versionAtStart;
        setSavedAt(nowTime());
        setSaveState(editVersion.current === versionAtStart ? 'saved' : 'dirty');
        if (!opts.silent) toast.show(opts.publish ? 'Treino publicado para o aluno.' : isTemplate ? 'Modelo salvo.' : 'Treino salvo.');
        if (newId) {
          skipLoad.current = newId;
          navigate(isTemplate ? `/treinos/modelos/${newId}/editar` : `/treinos/${newId}/editar`, { replace: true });
        }
        if (!isTemplate) void refresh();
        return true;
      } catch (err) {
        const msg = (err as { response?: { data?: { message?: string } } }).response?.data?.message ?? 'Falha ao salvar.';
        setSaveState('error');
        return fail(msg);
      } finally {
        savingRef.current = false;
      }
    },
    [days, meta, isTemplate, entityId, draftKey, navigate, toast, refresh],
  );

  // Autosave: servidor para modelos e rascunhos existentes; local para novos. Treinos publicados só salvam ao publicar.
  useEffect(() => {
    if (loading || saveState !== 'dirty') return;
    const t = window.setTimeout(() => {
      const serverAutosave = !!entityId && (isTemplate || meta.status === 'rascunho');
      if (serverAutosave && !validateDays(days)) {
        void save({ silent: true });
      } else if (!entityId) {
        localStorage.setItem(draftKey, JSON.stringify({ days, meta }));
        setSavedAt(nowTime());
        setSaveState('local');
      }
    }, AUTOSAVE_MS);
    return () => window.clearTimeout(t);
  }, [days, meta, loading, saveState, entityId, isTemplate, draftKey, save]);

  useEffect(() => {
    const onBefore = (e: BeforeUnloadEvent) => {
      if (entityId && editVersion.current !== savedVersion.current) e.preventDefault();
    };
    window.addEventListener('beforeunload', onBefore);
    return () => window.removeEventListener('beforeunload', onBefore);
  }, [entityId]);

  // Foco pendente (nova série via Enter)
  useEffect(() => {
    if (!pendingFocus.current) return;
    const el = document.querySelector<HTMLElement>(`[data-focus="${pendingFocus.current}"]`);
    if (el) {
      el.focus();
      if (el instanceof HTMLInputElement) el.select();
      pendingFocus.current = null;
    }
  });
  const requestFocus = useCallback((fid: string) => {
    pendingFocus.current = fid;
  }, []);

  const day = days.find((d) => d.key === activeDay) ?? days[0];
  const dayKey = day?.key;

  const saveRef = useRef(save);
  const undoRef = useRef(undo);
  const redoRef = useRef(redo);
  useEffect(() => {
    saveRef.current = save;
    undoRef.current = undo;
    redoRef.current = redo;
  }, [save, undo, redo]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();
      const native = e.target instanceof Element && !!e.target.closest('[data-native-undo]');
      if (mod && key === 'z' && !native && !e.altKey) {
        e.preventDefault();
        if (e.shiftKey) redoRef.current();
        else undoRef.current();
      } else if (mod && key === 'y' && !e.shiftKey && !native && !isMac) {
        e.preventDefault();
        redoRef.current();
      } else if (mod && key === 's') {
        e.preventDefault();
        void saveRef.current();
      } else if (mod && key === 'd') {
        e.preventDefault();
        if (focusedEx.current && dayKey) dispatch({ type: 'duplicateExercise', day: dayKey, ex: focusedEx.current });
      } else if (e.key === '/' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement)) {
        const el = document.querySelector<HTMLInputElement>('.we-side [data-catalog-search]');
        if (el && el.offsetParent) {
          e.preventDefault();
          e.stopPropagation();
          el.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [dayKey, dispatch]);

  const onPick = useCallback(
    (p: CatalogPick) => {
      if (!dayKey) return;
      dispatch({ type: 'addExercise', day: dayKey, ...p });
      setCatalogOpen(false);
      window.requestAnimationFrame(() => {
        const items = document.querySelectorAll('.we-ex');
        items[items.length - 1]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      });
    },
    [dayKey, dispatch],
  );

  const onFocusEx = useCallback((k: string) => {
    focusedEx.current = k;
  }, []);

  const onDragOverCard = useCallback((key: string, pos: 'before' | 'after') => {
    setDragOver((cur) => (cur?.key === key && cur.pos === pos ? cur : { key, pos }));
  }, []);

  const handleDrop = useCallback(
    (e: DragEvent, targetIndex: number) => {
      if (!dayKey) return;
      e.preventDefault();
      setDragOver(null);
      const moving = e.dataTransfer.getData(EX_MIME);
      if (moving) {
        dispatch({ type: 'moveExercise', day: dayKey, ex: moving, to: targetIndex });
        return;
      }
      const raw = e.dataTransfer.getData(CATALOG_MIME);
      if (!raw) return;
      try {
        const p = JSON.parse(raw) as CatalogPick;
        dispatch({ type: 'addExercise', day: dayKey, ...p, index: targetIndex });
      } catch {
        /* payload inválido: ignora */
      }
    },
    [dayKey, dispatch],
  );

  const exercisesOfDay = day?.exercises;
  const touchDrag = useTouchDrag({
    onOver: (t: DropTarget) => setDragOver(t),
    onDrop: (t: DropTarget, p: DragPayload) => {
      setDragOver(null);
      if (!t || !dayKey || !exercisesOfDay) return;
      const idx = t.key === '__end' ? exercisesOfDay.length : exercisesOfDay.findIndex((x) => x.key === t.key) + (t.pos === 'after' ? 1 : 0);
      if (p.kind === 'ex') dispatch({ type: 'moveExercise', day: dayKey, ex: p.key, to: idx });
      else {
        dispatch({ type: 'addExercise', day: dayKey, ...p.pick, index: idx });
        setCatalogOpen(false);
      }
    },
  });
  const onDropCard = useCallback(
    (e: DragEvent, key: string) => {
      const idx = exercisesOfDay?.findIndex((x) => x.key === key) ?? -1;
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
      handleDrop(e, idx + (e.clientY < r.top + r.height / 2 ? 0 : 1));
    },
    [exercisesOfDay, handleDrop],
  );

  const combos = useMemo(() => comboInfo(exercisesOfDay ?? []), [exercisesOfDay]);
  const studentName = students.find((s) => s.id === meta.studentId)?.name;
  const totals = useMemo(() => {
    let ex = 0;
    let sets = 0;
    for (const d of days) {
      ex += d.exercises.length;
      for (const e of d.exercises) sets += e.sets.length;
    }
    return { ex, sets };
  }, [days]);

  if (loading) return <Loader text="Abrindo editor…" />;
  if (error) {
    return (
      <EmptyState
        icon={<Dumbbell size={20} />}
        title={error}
        action={
          <Link to="/treinos" className={buttonClass('secondary')}>
            Voltar para Treinos
          </Link>
        }
      />
    );
  }

  const catalogEl = <ExerciseCatalog exercises={catalog} onPick={onPick} target={day?.name || 'o dia'} onTouchDrag={touchDrag} />;
  const published = meta.status === 'ativo' && !!entityId;

  return (
    <div className="we">
      <header className="we-top">
        <div className="we-top__left">
          <Link to={isTemplate ? '/treinos?aba=modelos' : '/treinos'} className={buttonClass('ghost', 'sm', true)} aria-label="Voltar para Treinos">
            <ArrowLeft size={18} />
          </Link>
          <div className="we-top__title">
            <span className="dc-eyebrow">{isTemplate ? 'Modelo de treino' : entityId ? `Treino${studentName ? ` · ${studentName}` : ''}` : 'Novo treino'}</span>
            <input
              className="we-title"
              data-native-undo=""
              value={meta.name}
              placeholder={isTemplate ? 'Nome do modelo' : 'Nome do treino (ex.: Hipertrofia ABC)'}
              aria-label="Nome do treino"
              onChange={(e) => patchMeta({ name: e.target.value })}
            />
          </div>
        </div>
        <div className="we-top__right">
          <SaveIndicator state={saveState} at={savedAt} live={live} />
          <div className="we-history" role="group" aria-label="Histórico de edição">
            <Button variant="ghost" size="sm" iconOnly icon={<Undo2 size={16} />} aria-label="Desfazer" title={`Desfazer (${MOD} Z)`} disabled={!canUndo} onClick={undo} />
            <Button variant="ghost" size="sm" iconOnly icon={<Redo2 size={16} />} aria-label="Refazer" title={`Refazer (${isMac ? '⇧⌘ Z' : 'Ctrl Y'})`} disabled={!canRedo} onClick={redo} />
          </div>
          <Button variant="ghost" size="sm" iconOnly icon={<Keyboard size={16} />} aria-label="Atalhos de teclado" title="Atalhos" onClick={() => setHelpOpen(true)} />
          {isTemplate ? (
            <>
              {entityId ? (
                <Button size="sm" icon={<Users size={15} />} onClick={() => navigate(`/treinos?aba=modelos&aplicar=${entityId}`)}>
                  Aplicar a alunos
                </Button>
              ) : null}
              <Button variant="primary" size="sm" icon={<Check size={15} />} onClick={() => void save()}>
                Salvar modelo
              </Button>
            </>
          ) : (
            <>
              <Button size="sm" onClick={() => void save()}>
                {published ? 'Salvar' : 'Salvar rascunho'}
              </Button>
              <Button variant="primary" size="sm" icon={<Send size={15} />} onClick={() => void save({ publish: true })}>
                {published ? 'Publicar alterações' : 'Publicar'}
              </Button>
            </>
          )}
        </div>
      </header>

      <div className="we-meta">
        {isTemplate ? (
          <label className="we-meta__f">
            <span>Duração padrão</span>
            <select className="dc-input" value={meta.durationDays} onChange={(e) => patchMeta({ durationDays: Number(e.target.value) })}>
              {[30, 45, 60, 90].map((d) => (
                <option key={d} value={d}>
                  {d} dias
                </option>
              ))}
            </select>
          </label>
        ) : (
          <>
            <label className="we-meta__f we-meta__f--grow">
              <span>Aluno</span>
              <select className="dc-input" value={meta.studentId} disabled={!!entityId} onChange={(e) => patchMeta({ studentId: e.target.value })}>
                <option value="">Escolha o aluno…</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
                {meta.studentId && !studentName ? <option value={meta.studentId}>Aluno vinculado</option> : null}
              </select>
            </label>
            <label className="we-meta__f">
              <span>Válido até</span>
              <input type="date" className="dc-input" value={meta.validUntil} onChange={(e) => patchMeta({ validUntil: e.target.value })} />
            </label>
          </>
        )}
        <label className="we-meta__f">
          <span>Objetivo</span>
          <input className="dc-input" data-native-undo="" value={meta.objective} onChange={(e) => patchMeta({ objective: e.target.value })} placeholder="Hipertrofia" />
        </label>
        <div className="we-meta__stats" aria-label="Resumo do treino">
          <span>
            <b className="dc-num">{days.length}</b> {days.length === 1 ? 'dia' : 'dias'}
          </span>
          <span>
            <b className="dc-num">{totals.ex}</b> exercícios
          </span>
          <span>
            <b className="dc-num">{totals.sets}</b> séries
          </span>
        </div>
      </div>

      <div className="we-grid">
        <aside className="we-side" aria-label="Biblioteca de exercícios">
          {catalogEl}
        </aside>

        <section className="we-build" aria-label="Montagem do treino">
          <div className="we-days" role="tablist" aria-label="Dias do treino">
            {days.map((d, i) => (
              <button key={d.key} type="button" role="tab" aria-selected={d.key === day?.key} className="we-day" onClick={() => setActiveDay(d.key)}>
                <span className="we-day__letter">{dayLetter(i)}</span>
                <span className="we-day__name">{d.name}</span>
                <span className="we-day__count dc-num">{d.exercises.length}</span>
                {!isTemplate ? <span className={`we-day__st we-day__st--${d.status}`} title={STATUS_LABEL[d.status]} /> : null}
              </button>
            ))}
            <button
              type="button"
              className="we-day we-day--add"
              onClick={() => {
                dispatch({ type: 'addDay' });
                setActiveDay(null);
                window.requestAnimationFrame(() => {
                  const tabs = document.querySelectorAll<HTMLButtonElement>('.we-day:not(.we-day--add)');
                  tabs[tabs.length - 1]?.click();
                });
              }}
            >
              <Plus size={15} /> Dia
            </button>
          </div>

          {day ? (
            <div className="we-dayhead">
              <input className="dc-input we-dayhead__name" value={day.name} aria-label="Nome do dia" onChange={(e) => dispatch({ type: 'renameDay', day: day.key, name: e.target.value })} />
              {!isTemplate ? (
                <div className="we-seg" role="group" aria-label="Situação do dia para o aluno">
                  {(['liberado', 'bloqueado'] as SessionStatus[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      aria-pressed={day.status === st || (st === 'liberado' && day.status === 'rascunho')}
                      onClick={() => dispatch({ type: 'dayStatus', day: day.key, status: st })}
                    >
                      {STATUS_LABEL[st]}
                    </button>
                  ))}
                </div>
              ) : null}
              <Button size="sm" variant="ghost" icon={<Copy size={15} />} onClick={() => dispatch({ type: 'duplicateDay', day: day.key })}>
                Duplicar dia
              </Button>
              <Button
                size="sm"
                variant="ghost"
                iconOnly
                className="we-danger"
                icon={<Trash2 size={15} />}
                aria-label="Excluir dia"
                title="Excluir dia"
                disabled={days.length <= 1}
                onClick={() => {
                  const idx = days.findIndex((d) => d.key === day.key);
                  dispatch({ type: 'removeDay', day: day.key });
                  setActiveDay(days[idx - 1]?.key ?? days[idx + 1]?.key ?? null);
                }}
              />
              <Button size="sm" className="we-cat-btn" icon={<Library size={15} />} onClick={() => setCatalogOpen(true)}>
                Exercício
              </Button>
            </div>
          ) : null}

          {day ? (
            <ol
              className="we-list"
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOver(null);
              }}
            >
              {day.exercises.map((ex, i) => (
                <ExerciseCard
                  key={ex.key}
                  day={day.key}
                  ex={ex}
                  index={i}
                  combo={combos.get(ex.key)}
                  linkedToNext={!!ex.comboId && day.exercises[i + 1]?.comboId === ex.comboId}
                  hasNext={i < day.exercises.length - 1}
                  dropPos={dragOver?.key === ex.key ? dragOver.pos : null}
                  dispatch={dispatch}
                  requestFocus={requestFocus}
                  onFocusEx={onFocusEx}
                  onDragOverCard={onDragOverCard}
                  onDropCard={onDropCard}
                  onTouchDrag={touchDrag}
                />
              ))}
              <li
                className={`we-drop${dragOver?.key === '__end' ? ' is-over' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  onDragOverCard('__end', 'after');
                }}
                onDrop={(e) => handleDrop(e, day.exercises.length)}
              >
                {day.exercises.length === 0 ? 'Arraste exercícios da biblioteca para cá ou clique neles para adicionar.' : 'Solte aqui para adicionar ao fim'}
              </li>
            </ol>
          ) : null}

          <label className="we-notes">
            <span>Orientações gerais para o aluno</span>
            <textarea className="dc-input" data-native-undo="" value={meta.notes} onChange={(e) => patchMeta({ notes: e.target.value })} placeholder="Aquecimento, progressão de carga, cuidados…" />
          </label>
        </section>
      </div>

      <Drawer open={catalogOpen} onClose={() => setCatalogOpen(false)} title="Adicionar exercício" className="we-cat-drawer">
        {catalogOpen ? catalogEl : null}
      </Drawer>

      <Modal open={helpOpen} onClose={() => setHelpOpen(false)} title="Atalhos do editor">
        <dl className="we-keys">
          <dt><kbd className="dc-kbd">Enter</kbd></dt>
          <dd>Nova série (com o cursor numa série)</dd>
          <dt><kbd className="dc-kbd">{MOD} D</kbd></dt>
          <dd>Duplicar o exercício em foco</dd>
          <dt><kbd className="dc-kbd">{MOD} Z</kbd></dt>
          <dd>Desfazer</dd>
          <dt><kbd className="dc-kbd">{isMac ? '⇧⌘ Z' : 'Ctrl Y'}</kbd></dt>
          <dd>Refazer</dd>
          <dt><kbd className="dc-kbd">{MOD} S</kbd></dt>
          <dd>Salvar agora</dd>
          <dt><kbd className="dc-kbd">/</kbd></dt>
          <dd>Buscar na biblioteca</dd>
          <dt><kbd className="dc-kbd">{MOD} K</kbd></dt>
          <dd>Paleta de comandos</dd>
        </dl>
        <p className="dc-muted we-keys__note">Modelos e rascunhos salvam sozinhos. Treinos já publicados guardam as edições até você clicar em “Publicar alterações”.</p>
      </Modal>
    </div>
  );
}
