import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCheck, MessageSquareText, Send, Star } from 'lucide-react';
import { apiClient } from '../api/client';
import { useWorkspace } from '../workspace/WorkspaceContext';
import { Card, CardHead } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { buttonClass } from '../components/ui/buttonClass';
import { FilterPill, Pill } from '../components/ui/Pill';
import { Avatar } from '../components/ui/Avatar';
import { EmptyState } from '../components/ui/EmptyState';
import { useToast } from '../components/ui/Toast';
import { Loader } from '../components/common/Loader';
import '../styles/workouts.css';

interface FeedbackResponse {
  id: string;
  author_name: string;
  author_role?: string;
  message: string;
  created_at?: string;
}

interface Feedback {
  id: string;
  student_id: string;
  student?: { id: string; full_name: string; avatar?: string | null } | null;
  workout_name: string;
  rating?: number;
  comment?: string | null;
  intensity?: string | null;
  has_pain?: boolean;
  pain_region?: string | null;
  pain_level?: number | null;
  duration_minutes?: number;
  status: string;
  created_at?: string;
  responses?: FeedbackResponse[];
}

type FilterId = 'novo' | 'pain' | 'respondido' | 'all';
const FILTERS: { id: FilterId; label: string; params: Record<string, string> }[] = [
  { id: 'novo', label: 'Pendentes', params: { status: 'novo' } },
  { id: 'pain', label: 'Com dor', params: { has_pain: '1', status: 'all' } },
  { id: 'respondido', label: 'Respondidos', params: { status: 'respondido' } },
  { id: 'all', label: 'Todos', params: { status: 'all' } },
];

const QUICK = [
  'Ótimo treino! Mantenha a constância.',
  'Vamos subir a carga na próxima sessão.',
  'Reduza a carga e foque na execução.',
  'Obrigado pelo retorno, vou ajustar seu treino.',
];

const PAIN_QUICK = ['Pare o exercício que gerou dor e me avise como evolui.', 'Vou adaptar o treino para poupar essa região.'];

function when(iso?: string) {
  if (!iso) return '';
  const d = new Date(iso);
  const diff = Math.round((Date.now() - d.getTime()) / 60000);
  if (diff < 60) return `${Math.max(1, diff)} min`;
  if (diff < 1440) return `${Math.round(diff / 60)} h`;
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
}

export function FeedbacksPage() {
  const toast = useToast();
  const { refresh } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const filterParam = params.get('filtro') as FilterId | null;
  const filter: FilterId = FILTERS.some((f) => f.id === filterParam) ? filterParam! : 'novo';
  const studentId = params.get('studentId');
  const [items, setItems] = useState<Feedback[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    const f = FILTERS.find((x) => x.id === filter)!;
    try {
      const r = await apiClient.get('/feedbacks', { params: { ...f.params, ...(studentId ? { student_id: studentId } : null) } });
      const list: Feedback[] = r.data?.data ?? [];
      setItems(list);
      setSelectedId((cur) => (cur && list.some((x) => x.id === cur) ? cur : (list[0]?.id ?? null)));
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [filter, studentId]);

  useEffect(() => {
    void load();
  }, [load]);

  const selected = useMemo(() => items.find((x) => x.id === selectedId) ?? null, [items, selectedId]);

  const send = async (status: 'respondido' | 'resolvido' = 'respondido') => {
    if (!selected || reply.trim().length < 3) return;
    setSending(true);
    try {
      const r = await apiClient.post(`/feedbacks/${selected.id}/respond`, { message: reply.trim(), status });
      const updated: Feedback = { ...selected, ...r.data.feedback, student: selected.student };
      setReply('');
      toast.show('Resposta enviada ao aluno.');
      // em "Pendentes", o item respondido sai da fila e o próximo é aberto
      if (filter === 'novo') {
        const idx = items.findIndex((x) => x.id === selected.id);
        const rest = items.filter((x) => x.id !== selected.id);
        setItems(rest);
        setSelectedId(rest[Math.min(idx, rest.length - 1)]?.id ?? null);
      } else {
        setItems((cur) => cur.map((x) => (x.id === updated.id ? updated : x)));
      }
      void refresh();
    } catch (e) {
      toast.show((e as { response?: { data?: { message?: string } } }).response?.data?.message ?? 'Falha ao enviar.', 'error');
    } finally {
      setSending(false);
    }
  };

  if (loading) return <Loader text="Carregando feedbacks…" />;

  return (
    <>
      <div className="dc-page-head">
        <div>
          <h1 className="dc-page-title">Feedbacks</h1>
          <p className="dc-page-sub">Relatos pós-treino dos alunos. Responda em segundos e siga para o próximo.</p>
        </div>
        {studentId ? (
          <Button size="sm" variant="ghost" onClick={() => setParams((cur) => { const n = new URLSearchParams(cur); n.delete('studentId'); return n; }, { replace: true })}>
            Ver de todos os alunos
          </Button>
        ) : null}
      </div>

      <div className="dc-toolbar">
        <div className="dc-filters" role="group" aria-label="Filtros">
          {FILTERS.map((f) => (
            <FilterPill
              key={f.id}
              active={filter === f.id}
              count={filter === f.id ? items.length : undefined}
              onClick={() => {
                setLoading(true);
                setParams((cur) => { const n = new URLSearchParams(cur); if (f.id === 'novo') n.delete('filtro'); else n.set('filtro', f.id); return n; }, { replace: true });
              }}
            >
              {f.label}
            </FilterPill>
          ))}
        </div>
      </div>

      {items.length === 0 ? (
        <Card>
          <EmptyState icon={<CheckCheck size={20} />} title={filter === 'novo' ? 'Nenhum feedback pendente' : 'Nada por aqui'} text={filter === 'novo' ? 'Tudo respondido. Novos relatos aparecem aqui assim que o aluno finaliza o treino.' : 'Troque o filtro.'} />
        </Card>
      ) : (
        <div className="fb-grid">
          <Card flush>
            <div className="fb-list" role="list">
              {items.map((f) => (
                <button key={f.id} type="button" role="listitem" className="fb-item" aria-current={f.id === selectedId} onClick={() => setSelectedId(f.id)}>
                  <Avatar src={f.student?.avatar} name={f.student?.full_name ?? '?'} />
                  <div className="fb-item__body">
                    <div className="fb-item__top">
                      <span className="fb-item__name">{f.student?.full_name ?? 'Aluno'}</span>
                      <span className="fb-item__time">{when(f.created_at)}</span>
                    </div>
                    <p className="fb-item__text">{f.comment || f.workout_name}</p>
                    <div className="fb-item__tags">
                      {f.has_pain ? <Pill tone="danger" dot>Dor{f.pain_region ? ` · ${f.pain_region}` : ''}</Pill> : null}
                      {f.status === 'novo' ? <Pill tone="brand">Novo</Pill> : <Pill tone="success">Respondido</Pill>}
                      {f.rating ? <Pill>{f.rating}/5</Pill> : null}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </Card>

          {selected ? (
            <div className="fb-detail">
              <Card>
                <CardHead
                  title={
                    <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <Avatar src={selected.student?.avatar} name={selected.student?.full_name ?? '?'} />
                      <span>
                        {selected.student?.full_name ?? 'Aluno'}
                        <small className="dc-faint" style={{ display: 'block', fontSize: 12, fontWeight: 600 }}>
                          {selected.workout_name} · {when(selected.created_at)}
                        </small>
                      </span>
                    </span>
                  }
                  action={
                    <Link to={`/alunos/${selected.student_id}?aba=feedbacks`} className={buttonClass('ghost', 'sm')}>
                      Abrir ficha
                    </Link>
                  }
                />
                <div className="fb-facts">
                  <div className="dc-inner">
                    <span>Nota</span>
                    <b>
                      {selected.rating ?? '—'}
                      <Star size={14} style={{ marginLeft: 4, verticalAlign: '-1px' }} color="var(--dc-warning)" />
                    </b>
                  </div>
                  <div className="dc-inner">
                    <span>Intensidade</span>
                    <b style={{ fontSize: 15 }}>{selected.intensity ?? '—'}</b>
                  </div>
                  <div className="dc-inner">
                    <span>Dor</span>
                    <b style={{ fontSize: 15, color: selected.has_pain ? 'var(--dc-danger)' : undefined }}>{selected.has_pain ? `${selected.pain_level ?? '?'}/10` : 'Não'}</b>
                  </div>
                </div>
                {selected.has_pain && selected.pain_region ? (
                  <p style={{ marginTop: 10, fontSize: 13 }}>
                    <Pill tone="danger" dot>
                      Região: {selected.pain_region}
                    </Pill>
                  </p>
                ) : null}
                <p className="fb-quote" style={{ marginTop: 14 }}>
                  {selected.comment || <span className="dc-faint">Sem comentário escrito.</span>}
                </p>
              </Card>

              {selected.responses?.length ? (
                <Card>
                  <CardHead title="Respostas" icon={<MessageSquareText size={16} />} />
                  <div className="fb-thread">
                    {selected.responses.map((r) => (
                      <div key={r.id} className="fb-msg">
                        <small>
                          {r.author_name} · {when(r.created_at)}
                        </small>
                        {r.message}
                      </div>
                    ))}
                  </div>
                </Card>
              ) : null}

              <Card>
                <div className="fb-reply">
                  <label htmlFor="fb-reply" className="wk-apply__label" style={{ margin: 0 }}>
                    Resposta rápida
                  </label>
                  <div className="fb-quick">
                    {(selected.has_pain ? [...PAIN_QUICK, ...QUICK] : QUICK).map((q) => (
                      <FilterPill key={q} active={false} onClick={() => setReply(q)}>
                        {q}
                      </FilterPill>
                    ))}
                  </div>
                  <textarea
                    id="fb-reply"
                    className="dc-input"
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    placeholder="Escreva sua orientação…"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                        e.preventDefault();
                        void send();
                      }
                    }}
                  />
                  <div className="fb-reply__foot">
                    <span className="dc-faint" style={{ fontSize: 12 }}>
                      <kbd className="dc-kbd">⌘ Enter</kbd> envia
                    </span>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <Button size="sm" disabled={sending || reply.trim().length < 3} onClick={() => void send('resolvido')}>
                        Enviar e resolver
                      </Button>
                      <Button size="sm" variant="primary" icon={<Send size={14} />} disabled={sending || reply.trim().length < 3} onClick={() => void send()}>
                        {sending ? 'Enviando…' : 'Responder'}
                      </Button>
                    </div>
                  </div>
                </div>
              </Card>
            </div>
          ) : null}
        </div>
      )}
    </>
  );
}
