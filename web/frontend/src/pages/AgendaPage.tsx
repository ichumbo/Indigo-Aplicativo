import { useCallback, useEffect, useMemo, useState, type DragEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { apiClient } from '../api/client';
import { useWorkspace, type AgendaEvent } from '../workspace/WorkspaceContext';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Drawer } from '../components/ui/Overlay';
import { Tabs } from '../components/ui/Tabs';
import { EmptyState } from '../components/ui/EmptyState';
import { SkeletonCard } from '../components/ui/Skeleton';
import { useToast } from '../components/ui/Toast';
import { apiError, todayKey } from '../finance/logic';
import '../styles/phase3.css';

type View = 'week' | 'month';

const TYPES: { id: string; label: string }[] = [
  { id: 'training', label: 'Treino acompanhado' },
  { id: 'assessment', label: 'Avaliação física' },
  { id: 'reassessment', label: 'Reavaliação' },
  { id: 'consultation', label: 'Consulta / conversa' },
  { id: 'manual', label: 'Outro' },
];
const STATUSES = [
  { id: 'scheduled', label: 'Agendado' },
  { id: 'confirmed', label: 'Confirmado' },
  { id: 'done', label: 'Concluído' },
  { id: 'cancelled', label: 'Cancelado' },
];
const DOW = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];

const pad = (n: number) => String(n).padStart(2, '0');
const keyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseKey = (k: string) => {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const addDays = (k: string, n: number) => {
  const d = parseKey(k);
  d.setDate(d.getDate() + n);
  return keyOf(d);
};
/** Segunda-feira da semana de k. */
const mondayOf = (k: string) => {
  const d = parseKey(k);
  return addDays(k, -((d.getDay() + 6) % 7));
};

interface Draft {
  id?: string;
  title: string;
  type: string;
  studentId: string;
  date: string;
  time: string;
  durationMinutes: number;
  notes: string;
  status: string;
}

const emptyDraft = (date: string): Draft => ({ title: '', type: 'training', studentId: '', date, time: '09:00', durationMinutes: 60, notes: '', status: 'scheduled' });

export function AgendaPage() {
  const toast = useToast();
  const { students, refresh: refreshWorkspace } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const view: View = params.get('visao') === 'mes' ? 'month' : 'week';
  const today = todayKey();
  const anchor = params.get('data') ?? today;

  const [events, setEvents] = useState<AgendaEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [overKey, setOverKey] = useState<string | null>(null);

  const range = useMemo(() => {
    if (view === 'week') {
      const start = mondayOf(anchor);
      return { start, days: Array.from({ length: 7 }, (_, i) => addDays(start, i)) };
    }
    const first = `${anchor.slice(0, 7)}-01`;
    const start = mondayOf(first);
    return { start, days: Array.from({ length: 42 }, (_, i) => addDays(start, i)) };
  }, [view, anchor]);

  const load = useCallback(async () => {
    try {
      const r = await apiClient.get('/agenda', { params: { from: range.days[0], to: range.days[range.days.length - 1] } });
      setEvents(r.data?.events ?? []);
    } catch {
      setEvents([]);
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    void load();
  }, [load]);

  const byDay = useMemo(() => {
    const m = new Map<string, AgendaEvent[]>();
    for (const e of events.toSorted((a, b) => a.time.localeCompare(b.time))) {
      const list = m.get(e.date) ?? [];
      list.push(e);
      m.set(e.date, list);
    }
    return m;
  }, [events]);

  // ?novo=1 abre a criação já preenchida (ex.: vindo da ficha do aluno)
  useEffect(() => {
    if (params.get('novo') === '1') {
      setDraft({ ...emptyDraft(today), studentId: params.get('studentId') ?? '' });
      setParams((cur) => { const n = new URLSearchParams(cur); n.delete('novo'); n.delete('studentId'); return n; }, { replace: true });
    }
  }, [params, setParams, today]);

  const setNav = (patch: Record<string, string | null>) =>
    setParams((cur) => {
      const n = new URLSearchParams(cur);
      for (const [k, v] of Object.entries(patch)) {
        if (v === null) n.delete(k);
        else n.set(k, v);
      }
      return n;
    }, { replace: true });

  const step = (dir: 1 | -1) => {
    if (view === 'week') setNav({ data: addDays(anchor, 7 * dir) });
    else {
      const d = parseKey(`${anchor.slice(0, 7)}-01`);
      d.setMonth(d.getMonth() + dir);
      setNav({ data: keyOf(d) });
    }
  };

  const title = useMemo(() => {
    if (view === 'month') {
      const t = parseKey(`${anchor.slice(0, 7)}-01`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
      return t.charAt(0).toUpperCase() + t.slice(1);
    }
    const a = parseKey(range.days[0]);
    const b = parseKey(range.days[6]);
    const fmt = (d: Date) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
    return `${fmt(a)} – ${fmt(b)}`;
  }, [view, anchor, range]);

  const save = async () => {
    if (!draft || !draft.title.trim()) return;
    setSaving(true);
    const body = {
      title: draft.title.trim(),
      type: draft.type,
      studentId: draft.studentId || null,
      date: draft.date,
      time: draft.time,
      durationMinutes: draft.durationMinutes,
      notes: draft.notes.trim() || null,
      status: draft.status,
    };
    try {
      if (draft.id) await apiClient.put(`/agenda/${encodeURIComponent(draft.id)}`, body);
      else await apiClient.post('/agenda', body);
      toast.show(draft.id ? 'Compromisso atualizado.' : 'Compromisso agendado.');
      setDraft(null);
      await load();
      void refreshWorkspace();
    } catch (e) {
      toast.show(apiError(e, 'Não foi possível salvar.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!draft?.id || !window.confirm('Excluir este compromisso?')) return;
    try {
      await apiClient.delete(`/agenda/${encodeURIComponent(draft.id)}`);
      toast.show('Compromisso excluído.');
      setDraft(null);
      await load();
      void refreshWorkspace();
    } catch (e) {
      toast.show(apiError(e, 'Não foi possível excluir.'), 'error');
    }
  };

  /** Remarcar arrastando: mantém o horário, troca o dia. Otimista com rollback. */
  const move = async (id: string, date: string) => {
    const ev = events.find((e) => e.id === id);
    if (!ev || ev.date === date) return;
    const prev = events;
    setEvents((cur) => cur.map((e) => (e.id === id ? { ...e, date } : e)));
    try {
      await apiClient.put(`/agenda/${encodeURIComponent(id)}`, { date });
      toast.show(`Remarcado para ${parseKey(date).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })}.`);
      void refreshWorkspace();
    } catch (e) {
      setEvents(prev);
      toast.show(apiError(e, 'Não foi possível remarcar.'), 'error');
    }
  };

  const dropProps = (key: string) => ({
    onDragOver: (e: DragEvent) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      if (overKey !== key) setOverKey(key);
    },
    onDragLeave: () => setOverKey((k) => (k === key ? null : k)),
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      setOverKey(null);
      const id = e.dataTransfer.getData('text/agenda-id');
      if (id) void move(id, key);
    },
    'data-over': overKey === key,
  });

  const openEdit = (e: AgendaEvent) =>
    setDraft({
      id: e.id,
      title: e.title,
      type: e.type === 'session' ? 'training' : e.type,
      studentId: e.studentId ?? '',
      date: e.date,
      time: e.time,
      durationMinutes: e.durationMinutes ?? 60,
      notes: e.notes ?? '',
      status: e.status ?? 'scheduled',
    });

  // div com role=button: o Chrome não inicia arrastar a partir de <button>.
  const renderEvent = (e: AgendaEvent) => (
    <div
      key={e.id}
      role="button"
      tabIndex={0}
      className="ag-evt"
      draggable
      data-type={e.type}
      data-status={e.status}
      onDragStart={(ev) => {
        ev.stopPropagation();
        ev.dataTransfer.setData('text/agenda-id', e.id);
        ev.dataTransfer.setData('text/plain', e.title);
        ev.dataTransfer.effectAllowed = 'move';
      }}
      onClick={(ev) => {
        ev.stopPropagation();
        openEdit(e);
      }}
      onKeyDown={(ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          ev.stopPropagation();
          openEdit(e);
        }
      }}
      title="Clique para editar · arraste para remarcar"
      aria-label={`${e.time} ${e.title}${e.studentName ? `, ${e.studentName}` : ''}. Enter para editar.`}
    >
      <span className="ag-evt__title"><time>{e.time}</time> {e.title}</span>
      {e.studentName ? <span className="ag-evt__sub">{e.studentName}</span> : null}
    </div>
  );

  const monthNum = anchor.slice(0, 7);

  return (
    <>
      <div className="dc-page-head">
        <div>
          <h1 className="dc-page-title">Agenda</h1>
          <p className="dc-page-sub">Treinos acompanhados, avaliações e consultas. Arraste um compromisso para remarcar.</p>
        </div>
        <Button variant="primary" icon={<Plus size={15} />} data-tour="agenda.new" onClick={() => setDraft(emptyDraft(view === 'week' && anchor !== today ? range.days[0] : today))}>
          Novo compromisso
        </Button>
      </div>

      <div className="ag-head">
        <Tabs<View>
          label="Visão da agenda"
          value={view}
          onChange={(v) => setNav({ visao: v === 'month' ? 'mes' : null })}
          items={[{ id: 'week', label: 'Semana' }, { id: 'month', label: 'Mês' }]}
        />
        <span className="p3-spacer" />
        <Button size="sm" variant="ghost" iconOnly aria-label="Anterior" icon={<ChevronLeft size={16} />} onClick={() => step(-1)} />
        <span className="ag-head__title" aria-live="polite">{title}</span>
        <Button size="sm" variant="ghost" iconOnly aria-label="Próximo" icon={<ChevronRight size={16} />} onClick={() => step(1)} />
        <Button size="sm" onClick={() => setNav({ data: null })}>Hoje</Button>
      </div>

      {loading ? (
        <SkeletonCard lines={6} />
      ) : view === 'week' ? (
        <>
          <div className="ag-week">
            {range.days.map((k, i) => {
              const d = parseKey(k);
              const list = byDay.get(k) ?? [];
              return (
                <section key={k} className="ag-day" data-today={k === today} aria-label={d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })} {...dropProps(k)}>
                  <div className="ag-day__head">
                    <span className="ag-day__dow">{DOW[i]}</span>
                    <span className="ag-day__num">{d.getDate()}</span>
                  </div>
                  <div className="ag-day__body">
                    {list.map(renderEvent)}
                    <button type="button" className="ag-add" onClick={() => setDraft(emptyDraft(k))} aria-label={`Novo compromisso em ${d.toLocaleDateString('pt-BR')}`}>
                      + adicionar
                    </button>
                  </div>
                </section>
              );
            })}
          </div>
          {events.length === 0 ? (
            <Card style={{ marginTop: 12 }}>
              <EmptyState icon={<CalendarDays size={20} />} title="Semana livre" text="Nenhum compromisso nesta semana. Clique em um dia para agendar." />
            </Card>
          ) : null}
        </>
      ) : (
        <div className="ag-month">
          {DOW.map((d) => <div key={d} className="ag-month__dow">{d}</div>)}
          {range.days.map((k) => {
            const list = byDay.get(k) ?? [];
            return (
              <div
                key={k}
                className="ag-cell"
                role="button"
                tabIndex={0}
                aria-label={`${parseKey(k).toLocaleDateString('pt-BR')}: ${list.length} compromisso(s)`}
                data-out={k.slice(0, 7) !== monthNum}
                data-today={k === today}
                data-count={list.length}
                onClick={() => setNav({ visao: null, data: k })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setNav({ visao: null, data: k });
                  }
                }}
                {...dropProps(k)}
              >
                <span className="ag-cell__num">{parseKey(k).getDate()}</span>
                {list.slice(0, 3).map(renderEvent)}
                {list.length > 3 ? <span className="ag-more">+{list.length - 3}</span> : null}
              </div>
            );
          })}
        </div>
      )}

      <Drawer
        open={Boolean(draft)}
        onClose={() => setDraft(null)}
        title={draft?.id ? 'Editar compromisso' : 'Novo compromisso'}
        footer={
          <>
            {draft?.id ? <Button variant="ghost" icon={<Trash2 size={14} />} onClick={() => void remove()} style={{ marginRight: 'auto', color: 'var(--dc-danger)' }}>Excluir</Button> : null}
            <Button onClick={() => setDraft(null)}>Cancelar</Button>
            <Button variant="primary" disabled={saving || !draft?.title.trim()} onClick={() => void save()}>{saving ? 'Salvando…' : 'Salvar'}</Button>
          </>
        }
      >
        {draft ? (
          <form className="p3-form" onSubmit={(e) => { e.preventDefault(); void save(); }}>
            <div className="dc-field" style={{ margin: 0 }}>
              <label htmlFor="ag-title">Título</label>
              <input id="ag-title" className="dc-input" value={draft.title} maxLength={255} required placeholder="Ex.: Treino A acompanhado" onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            </div>
            <div className="p3-form__grid">
              <div className="dc-field" style={{ margin: 0 }}>
                <label htmlFor="ag-type">Tipo</label>
                <select id="ag-type" className="dc-input p3-select" value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value })}>
                  {TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                </select>
              </div>
              <div className="dc-field" style={{ margin: 0 }}>
                <label htmlFor="ag-student">Aluno</label>
                <select id="ag-student" className="dc-input p3-select" value={draft.studentId} onChange={(e) => setDraft({ ...draft, studentId: e.target.value })}>
                  <option value="">Sem aluno</option>
                  {students.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div className="dc-field" style={{ margin: 0 }}>
                <label htmlFor="ag-date">Data</label>
                <input id="ag-date" type="date" className="dc-input" value={draft.date} required onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
              </div>
              <div className="dc-field" style={{ margin: 0 }}>
                <label htmlFor="ag-time">Horário</label>
                <input id="ag-time" type="time" className="dc-input" value={draft.time} required onChange={(e) => setDraft({ ...draft, time: e.target.value })} />
              </div>
              <div className="dc-field" style={{ margin: 0 }}>
                <label htmlFor="ag-dur">Duração (min)</label>
                <input id="ag-dur" type="number" min={5} max={720} step={5} className="dc-input" value={draft.durationMinutes} onChange={(e) => setDraft({ ...draft, durationMinutes: Number(e.target.value) || 60 })} />
              </div>
              <div className="dc-field" style={{ margin: 0 }}>
                <label htmlFor="ag-status">Situação</label>
                <select id="ag-status" className="dc-input p3-select" value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value })}>
                  {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                </select>
              </div>
            </div>
            <div className="dc-field" style={{ margin: 0 }}>
              <label htmlFor="ag-notes">Observações</label>
              <textarea id="ag-notes" className="dc-input" value={draft.notes} maxLength={2000} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} />
            </div>
          </form>
        ) : null}
      </Drawer>
    </>
  );
}

export default AgendaPage;
