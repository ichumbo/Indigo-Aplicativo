import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Archive, BookmarkPlus, CalendarPlus, Copy, Dumbbell, LayoutTemplate, Pencil, Plus, Send, Trash2, Users } from 'lucide-react';
import { apiClient } from '../api/client';
import { useWorkspace } from '../workspace/WorkspaceContext';
import { shortDate } from '../workspace/derive';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { buttonClass } from '../components/ui/buttonClass';
import { Tabs } from '../components/ui/Tabs';
import { FilterPill, Pill } from '../components/ui/Pill';
import { SearchInput } from '../components/ui/SearchInput';
import { EmptyState } from '../components/ui/EmptyState';
import { Avatar } from '../components/ui/Avatar';
import { Modal } from '../components/ui/Overlay';
import { useToast } from '../components/ui/Toast';
import { Loader } from '../components/common/Loader';
import { ExerciseCollage, ExerciseThumb } from '../components/ui/ExerciseThumb';
import { ApplyDrawer, type ApplySource } from '../workouts/ApplyDrawer';
import { planExercises, templateExercises, daysUntil, dayLetter, orderedSessions, sessionExerciseCount, sessionName, type RawPlan, type RawSession, type WorkoutTemplate } from '../workouts/model';
import '../styles/workouts.css';

type Tab = 'alunos' | 'modelos';
type FilterId = 'all' | 'ativo' | 'rascunho' | 'expiring' | 'expired' | 'blocked' | 'archived';

const EXPIRING = 15;

const FILTERS: { id: FilterId; label: string; test: (p: RawPlan) => boolean }[] = [
  { id: 'all', label: 'Todos', test: (p) => p.status !== 'arquivado' },
  { id: 'ativo', label: 'Ativos', test: (p) => p.status === 'ativo' },
  { id: 'rascunho', label: 'Rascunhos', test: (p) => p.status === 'rascunho' },
  { id: 'expiring', label: 'Vencendo', test: (p) => p.status === 'ativo' && (daysUntil(p.valid_until) ?? 999) >= 0 && (daysUntil(p.valid_until) ?? 999) <= EXPIRING },
  { id: 'expired', label: 'Vencidos', test: (p) => p.status !== 'arquivado' && (daysUntil(p.valid_until) ?? 0) < 0 },
  { id: 'blocked', label: 'Com dia bloqueado', test: (p) => p.status !== 'arquivado' && (p.sessions ?? []).some((s) => s.status === 'bloqueado') },
  { id: 'archived', label: 'Arquivados', test: (p) => p.status === 'arquivado' },
];

const isFilter = (v: string | null): v is FilterId => FILTERS.some((f) => f.id === v);
const errMsg = (e: unknown, fb: string) => (e as { response?: { data?: { message?: string } } }).response?.data?.message ?? fb;

function StatusPill({ p }: { p: RawPlan }) {
  if (p.status === 'rascunho') return <Pill dot>Rascunho</Pill>;
  if (p.status === 'arquivado') return <Pill>Arquivado</Pill>;
  const d = daysUntil(p.valid_until);
  if (d !== null && d < 0) return <Pill tone="danger" dot>Vencido</Pill>;
  if (d !== null && d <= EXPIRING) return <Pill tone="warning" dot>Vence em {d}d</Pill>;
  return <Pill tone="success" dot>Ativo</Pill>;
}

function SessionChip({ s, i, busy, onToggle }: { s: RawSession; i: number; busy: boolean; onToggle: () => void }) {
  const name = sessionName(s, i);
  const label = s.status === 'bloqueado' ? 'Bloqueado — clique para liberar' : s.status === 'rascunho' ? 'Rascunho — clique para liberar' : 'Liberado — clique para bloquear';
  return (
    <button type="button" className={`wk-sess wk-sess--${s.status}`} disabled={busy} onClick={onToggle} title={`${name}: ${label}`} aria-label={`${name}: ${label}`}>
      <b>{dayLetter(i)}</b>
      <span>{name}</span>
    </button>
  );
}

function ExerciseStrip({ items }: { items: { name: string; group: string | null }[] }) {
  if (items.length === 0) return null;
  const shown = items.slice(0, 5);
  return (
    <div className="wk-strip" aria-label={`${items.length} exercícios`}>
      {shown.map((e, i) => (
        <ExerciseThumb key={`${e.name}-${i}`} name={e.name} group={e.group} size={30} />
      ))}
      {items.length > shown.length ? <span className="wk-strip__more dc-num">+{items.length - shown.length}</span> : null}
    </div>
  );
}

export function WorkoutsPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const { students, refresh } = useWorkspace();
  const [plans, setPlans] = useState<RawPlan[]>([]);
  const [templates, setTemplates] = useState<WorkoutTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<Set<string>>(() => new Set());
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [confirmDelete, setConfirmDelete] = useState<WorkoutTemplate | null>(null);
  const [applyOverride, setApplyOverride] = useState<{ source: ApplySource | null; students: string[] } | null>(null);

  const tab: Tab = params.get('aba') === 'modelos' ? 'modelos' : 'alunos';
  const filterParam = params.get('filtro');
  const filter: FilterId = isFilter(filterParam) ? filterParam : 'all';
  const aplicarPara = params.get('aplicarPara');
  const aplicarTpl = params.get('aplicar');

  const setParam = useCallback(
    (patch: Record<string, string | null>) =>
      setParams(
        (cur) => {
          const next = new URLSearchParams(cur);
          for (const [k, v] of Object.entries(patch)) {
            if (v === null) next.delete(k);
            else next.set(k, v);
          }
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );

  const load = useCallback(async () => {
    const [w, t] = await Promise.allSettled([apiClient.get('/workouts', { params: { status: 'all' } }), apiClient.get('/workout-templates')]);
    if (w.status === 'fulfilled') setPlans(w.value.data?.workouts ?? []);
    if (t.status === 'fulfilled') setTemplates(t.value.data?.templates ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const markBusy = (id: string, on: boolean) =>
    setBusy((cur) => {
      const next = new Set(cur);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const patchPlan = (id: string, fn: (p: RawPlan) => RawPlan) => setPlans((cur) => cur.map((p) => (p.id === id ? fn(p) : p)));

  const toggleSession = async (plan: RawPlan, s: RawSession) => {
    const next = s.status === 'liberado' ? 'bloqueado' : 'liberado';
    markBusy(s.id, true);
    patchPlan(plan.id, (p) => ({ ...p, sessions: p.sessions?.map((x) => (x.id === s.id ? { ...x, status: next } : x)) }));
    try {
      const r = await apiClient.patch(`/workouts/${plan.id}/sessions/${s.id}`, { status: next });
      patchPlan(plan.id, (p) => ({ ...p, status: r.data?.planStatus ?? p.status }));
      toast.show(next === 'liberado' ? 'Dia liberado para o aluno.' : 'Dia bloqueado.');
    } catch (e) {
      patchPlan(plan.id, (p) => ({ ...p, sessions: p.sessions?.map((x) => (x.id === s.id ? { ...x, status: s.status } : x)) }));
      toast.show(errMsg(e, 'Não foi possível alterar.'), 'error');
    } finally {
      markBusy(s.id, false);
    }
  };

  const renew = async (plan: RawPlan, days = 30) => {
    markBusy(plan.id, true);
    try {
      const r = await apiClient.post(`/workouts/${plan.id}/renew`, { days });
      patchPlan(plan.id, (p) => ({ ...p, valid_until: r.data?.workout?.valid_until ?? p.valid_until, status: r.data?.workout?.status ?? p.status }));
      toast.show(`Validade até ${shortDate((r.data?.workout?.valid_until ?? '').slice(0, 10) || null)}.`);
      void refresh();
    } catch (e) {
      toast.show(errMsg(e, 'Não foi possível renovar.'), 'error');
    } finally {
      markBusy(plan.id, false);
    }
  };

  const release = async (plan: RawPlan) => {
    markBusy(plan.id, true);
    try {
      await apiClient.put(`/workouts/${plan.id}`, { status: 'ativo' });
      patchPlan(plan.id, (p) => ({ ...p, status: 'ativo', sessions: p.sessions?.map((x) => (x.status === 'rascunho' ? { ...x, status: 'liberado' } : x)) }));
      toast.show('Treino liberado para o aluno.');
      void refresh();
    } catch (e) {
      toast.show(errMsg(e, 'Não foi possível liberar.'), 'error');
    } finally {
      markBusy(plan.id, false);
    }
  };

  const archive = async (plan: RawPlan) => {
    markBusy(plan.id, true);
    try {
      await apiClient.delete(`/workouts/${plan.id}`);
      patchPlan(plan.id, (p) => ({ ...p, status: 'arquivado' }));
      toast.show('Treino arquivado.');
      void refresh();
    } catch (e) {
      toast.show(errMsg(e, 'Não foi possível arquivar.'), 'error');
    } finally {
      markBusy(plan.id, false);
    }
  };

  const saveAsTemplate = async (plan: RawPlan) => {
    markBusy(plan.id, true);
    try {
      const r = await apiClient.post('/workout-templates', { fromWorkoutId: plan.id });
      setTemplates((cur) => [r.data.template, ...cur]);
      toast.show('Modelo criado a partir do treino.');
    } catch (e) {
      toast.show(errMsg(e, 'Não foi possível criar o modelo.'), 'error');
    } finally {
      markBusy(plan.id, false);
    }
  };

  const duplicateTemplate = async (t: WorkoutTemplate) => {
    try {
      const r = await apiClient.post(`/workout-templates/${t.id}/duplicate`);
      setTemplates((cur) => [r.data.template, ...cur]);
      toast.show('Modelo duplicado.');
    } catch (e) {
      toast.show(errMsg(e, 'Não foi possível duplicar.'), 'error');
    }
  };

  const deleteTemplate = async (t: WorkoutTemplate) => {
    try {
      await apiClient.delete(`/workout-templates/${t.id}`);
      setTemplates((cur) => cur.filter((x) => x.id !== t.id));
      toast.show('Modelo excluído.');
    } catch (e) {
      toast.show(errMsg(e, 'Não foi possível excluir.'), 'error');
    } finally {
      setConfirmDelete(null);
    }
  };

  const counts = useMemo(() => {
    const out = {} as Record<FilterId, number>;
    for (const f of FILTERS) out[f.id] = plans.filter(f.test).length;
    return out;
  }, [plans]);

  const rows = useMemo(() => {
    const test = FILTERS.find((f) => f.id === filter)!.test;
    const q = deferredQuery.trim().toLowerCase();
    return plans
      .filter((p) => test(p) && (!q || `${p.name} ${p.student?.full_name ?? ''}`.toLowerCase().includes(q)))
      .toSorted((a, b) => (daysUntil(a.valid_until) ?? 9999) - (daysUntil(b.valid_until) ?? 9999));
  }, [plans, filter, deferredQuery]);

  const withoutPlan = useMemo(() => {
    const covered = new Set(plans.filter((p) => p.status === 'ativo' && (daysUntil(p.valid_until) ?? 0) >= 0).map((p) => p.student_id));
    return students.filter((s) => s.active && !covered.has(s.id));
  }, [plans, students]);

  // Abertura do drawer de aplicar: via URL (?aplicarPara=ids ou ?aplicar=tplId) ou por ação local.
  const applyFromUrl = params.has('aplicarPara') || aplicarTpl ? { source: aplicarTpl ? ({ kind: 'template', id: aplicarTpl } as ApplySource) : null, students: aplicarPara ? aplicarPara.split(',').filter(Boolean) : [] } : null;
  const applyState = applyOverride ?? applyFromUrl;
  const closeApply = () => {
    setApplyOverride(null);
    setParam({ aplicarPara: null, aplicar: null });
  };

  if (loading) return <Loader text="Carregando treinos…" />;

  const activeCount = plans.filter((p) => p.status === 'ativo').length;

  return (
    <>
      <div className="dc-page-head" data-tour="workouts.head">
        <div>
          <h1 className="dc-page-title">Treinos</h1>
          <p className="dc-page-sub">
            {activeCount} ativos · {counts.expiring} vencendo · {counts.rascunho} rascunhos · {templates.length} {templates.length === 1 ? 'modelo' : 'modelos'}
          </p>
        </div>
        <div className="dc-page-head__actions" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button icon={<Users size={16} />} data-tour="workouts.apply" onClick={() => setApplyOverride({ source: null, students: [] })}>
            Aplicar modelo
          </Button>
          <Link to="/treinos/modelos/novo" className={buttonClass('secondary')}>
            <LayoutTemplate size={16} /> Novo modelo
          </Link>
          <Link to="/treinos/novo" className={buttonClass('primary')}>
            <Plus size={16} /> Montar treino
          </Link>
        </div>
      </div>

      <div style={{ marginBottom: 14 }}>
        <Tabs
          label="Visão de treinos"
          value={tab}
          onChange={(t) => setParam({ aba: t === 'alunos' ? null : t })}
          items={[
            { id: 'alunos', label: 'Por aluno', count: counts.all },
            { id: 'modelos', label: 'Modelos', count: templates.length },
          ]}
        />
      </div>

      {tab === 'alunos' ? (
        <>
          <div className="dc-toolbar">
            <SearchInput
              className="dc-toolbar__search"
              label="Buscar treinos"
              placeholder="Buscar por aluno ou treino…"
              shortcut="/"
              data-page-search=""
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <div className="dc-filters" role="group" aria-label="Filtros">
              {FILTERS.map((f) => (
                <FilterPill key={f.id} active={filter === f.id} count={counts[f.id]} onClick={() => setParam({ filtro: f.id === 'all' ? null : f.id })}>
                  {f.label}
                </FilterPill>
              ))}
            </div>
          </div>

          {withoutPlan.length > 0 && filter === 'all' ? (
            <div className="dc-inner" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 13 }}>
                <b>{withoutPlan.length}</b> {withoutPlan.length === 1 ? 'aluno ativo está' : 'alunos ativos estão'} sem treino válido.
              </span>
              <Button size="sm" icon={<Send size={14} />} onClick={() => setApplyOverride({ source: null, students: withoutPlan.map((s) => s.id) })}>
                Aplicar modelo a eles
              </Button>
            </div>
          ) : null}

          <Card flush>
            {rows.length === 0 ? (
              <EmptyState
                icon={<Dumbbell size={20} />}
                title={plans.length === 0 ? 'Nenhum treino ainda' : 'Nada neste filtro'}
                text={plans.length === 0 ? 'Monte o primeiro treino ou aplique um modelo a vários alunos de uma vez.' : 'Troque o filtro ou a busca.'}
                action={
                  plans.length === 0 ? (
                    <Link to="/treinos/novo" className={buttonClass('primary')}>
                      <Plus size={16} /> Montar treino
                    </Link>
                  ) : undefined
                }
              />
            ) : (
              <div className="wk-list">
                {rows.map((p) => {
                  const sessions = orderedSessions(p);
                  const d = daysUntil(p.valid_until);
                  const isBusy = busy.has(p.id);
                  return (
                    <div className="wk-row" key={p.id}>
                      <div className="dc-student-cell">
                        <Avatar src={p.student?.avatar} name={p.student?.full_name ?? '?'} />
                        <div className="wk-plan">
                          <Link to={`/treinos/${p.id}/editar`} className="wk-plan__name">
                            {p.name}
                          </Link>
                          <small>
                            <Link to={`/alunos/${p.student_id}?aba=workouts`} style={{ color: 'inherit' }}>
                              {p.student?.full_name ?? 'Aluno'}
                            </Link>{' '}
                            · {sessions.reduce((n, s) => n + sessionExerciseCount(s), 0)} exercícios
                          </small>
                        </div>
                      </div>
                      <div className="wk-mid">
                        <div className="wk-sessions" aria-label="Dias do treino">
                          {sessions.length === 0 ? <span className="dc-faint">Sem dias</span> : null}
                          {sessions.map((s, i) => (
                            <SessionChip key={s.id} s={s} i={i} busy={busy.has(s.id) || p.status === 'arquivado'} onToggle={() => void toggleSession(p, s)} />
                          ))}
                        </div>
                        <ExerciseStrip items={planExercises(p)} />
                      </div>
                      <div className="wk-exp">
                        <div className="wk-exp__line">
                          <StatusPill p={p} />
                        </div>
                        <span className="dc-num dc-faint" style={{ fontSize: 12 }}>
                          {p.valid_until ? `até ${shortDate(p.valid_until.slice(0, 10))}${d !== null ? ` · ${d < 0 ? `${-d}d atrás` : `${d}d`}` : ''}` : 'sem validade'}
                        </span>
                      </div>
                      <div className="wk-actions">
                        {p.status === 'rascunho' ? (
                          <Button size="sm" variant="primary" icon={<Send size={14} />} disabled={isBusy} onClick={() => void release(p)}>
                            Liberar
                          </Button>
                        ) : p.status !== 'arquivado' ? (
                          <Button size="sm" icon={<CalendarPlus size={14} />} disabled={isBusy} onClick={() => void renew(p)} title="Estender validade em 30 dias">
                            +30d
                          </Button>
                        ) : null}
                        <Link to={`/treinos/${p.id}/editar`} className={buttonClass('ghost', 'sm', true)} aria-label={`Editar ${p.name}`} title="Editar">
                          <Pencil size={15} />
                        </Link>
                        <Button size="sm" variant="ghost" iconOnly icon={<Users size={15} />} aria-label="Aplicar a outros alunos" title="Aplicar a outros alunos" onClick={() => setApplyOverride({ source: { kind: 'workout', id: p.id }, students: [] })} />
                        <Button size="sm" variant="ghost" iconOnly icon={<BookmarkPlus size={15} />} aria-label="Salvar como modelo" title="Salvar como modelo" disabled={isBusy} onClick={() => void saveAsTemplate(p)} />
                        {p.status !== 'arquivado' ? (
                          <Button size="sm" variant="ghost" iconOnly className="we-danger" icon={<Archive size={15} />} aria-label="Arquivar" title="Arquivar" disabled={isBusy} onClick={() => void archive(p)} />
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </>
      ) : (
        <>
          {templates.length === 0 ? (
            <Card>
              <EmptyState
                icon={<LayoutTemplate size={20} />}
                title="Sua biblioteca de modelos está vazia"
                text="Crie um modelo (ex.: Hipertrofia ABC) e aplique a vários alunos em 1 clique. Também dá para salvar qualquer treino existente como modelo."
                action={
                  <Link to="/treinos/modelos/novo" className={buttonClass('primary')}>
                    <Plus size={16} /> Novo modelo
                  </Link>
                }
              />
            </Card>
          ) : (
            <div className="wk-tpls">
              {templates.map((t) => {
                const exCount = (t.sessions ?? []).reduce((n, s) => n + (s.exercises?.length ?? 0), 0);
                return (
                  <Card key={t.id} className="wk-tpl" as="article">
                    <Link to={`/treinos/modelos/${t.id}/editar`} className="wk-tpl__cover" tabIndex={-1} aria-hidden="true">
                      <ExerciseCollage items={templateExercises(t)} />
                    </Link>
                    <div className="wk-tpl__head">
                      <div style={{ minWidth: 0 }}>
                        <Link to={`/treinos/modelos/${t.id}/editar`} className="wk-tpl__name">
                          {t.name}
                        </Link>
                        <p className="dc-faint" style={{ fontSize: 12, marginTop: 2 }}>
                          {t.objective || 'Sem objetivo'} · {t.duration_days ?? 60} dias
                        </p>
                      </div>
                      <Button size="sm" variant="ghost" iconOnly className="we-danger" icon={<Trash2 size={15} />} aria-label={`Excluir ${t.name}`} title="Excluir" onClick={() => setConfirmDelete(t)} />
                    </div>
                    <ol className="wk-tpl__days">
                      {(t.sessions ?? []).map((s, i) => (
                        <li key={i}>
                          <b>{dayLetter(i)}</b> {s.name}
                        </li>
                      ))}
                    </ol>
                    <div className="wk-tpl__stats">
                      <span>
                        <b>{t.sessions?.length ?? 0}</b> {(t.sessions?.length ?? 0) === 1 ? 'dia' : 'dias'}
                      </span>
                      <span>
                        <b>{exCount}</b> exercícios
                      </span>
                      <span>
                        aplicado <b>{t.times_applied ?? 0}</b>×
                      </span>
                    </div>
                    <div className="wk-tpl__foot">
                      <Button size="sm" variant="primary" icon={<Send size={14} />} onClick={() => setApplyOverride({ source: { kind: 'template', id: t.id }, students: [] })}>
                        Aplicar
                      </Button>
                      <Button size="sm" icon={<Pencil size={14} />} onClick={() => navigate(`/treinos/modelos/${t.id}/editar`)}>
                        Editar
                      </Button>
                      <Button size="sm" variant="ghost" icon={<Copy size={14} />} onClick={() => void duplicateTemplate(t)}>
                        Duplicar
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}

      {applyState ? (
        <ApplyDrawer
          key={`${applyState.source?.id ?? 'x'}-${applyState.students.join(',')}`}
          onClose={closeApply}
          onApplied={() => {
            setApplyOverride(null);
            setParam({ aplicarPara: null, aplicar: null, aba: null, filtro: null });
            void load();
            void refresh();
          }}
          templates={templates}
          workouts={plans.filter((p) => p.status !== 'arquivado')}
          students={students}
          initialSource={applyState.source}
          initialStudents={applyState.students}
        />
      ) : null}

      <Modal
        open={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        title="Excluir modelo?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmDelete(null)}>
              Cancelar
            </Button>
            <Button variant="danger" icon={<Trash2 size={15} />} onClick={() => confirmDelete && void deleteTemplate(confirmDelete)}>
              Excluir
            </Button>
          </>
        }
      >
        <p className="dc-muted" style={{ fontSize: 14 }}>
          “{confirmDelete?.name}” sai da biblioteca. Os treinos já aplicados aos alunos não mudam.
        </p>
      </Modal>
    </>
  );
}

