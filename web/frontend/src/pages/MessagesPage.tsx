import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Dumbbell, MessageSquare, MessageSquareText, Megaphone, Send, User, Wallet, X } from 'lucide-react';
import { apiClient } from '../api/client';
import { useWorkspace } from '../workspace/WorkspaceContext';
import { Card, CardHead } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { buttonClass } from '../components/ui/buttonClass';
import { FilterPill, Pill } from '../components/ui/Pill';
import { Avatar } from '../components/ui/Avatar';
import { EmptyState } from '../components/ui/EmptyState';
import { SearchInput } from '../components/ui/SearchInput';
import { SkeletonCard } from '../components/ui/Skeleton';
import { useToast } from '../components/ui/Toast';
import { apiError } from '../finance/logic';
import '../styles/workouts.css';
import '../styles/phase3.css';

interface Conversation {
  id: string;
  student: { id: string; name: string; avatar?: string | null; main_goal?: string | null; status?: string | null };
  lastMessage?: { text: string; created_at?: string; sender_role?: string } | null;
  unreadCount: number;
}

interface ChatMessage {
  id: string;
  sender_role: string;
  text: string;
  created_at?: string;
}

/** Respostas prontas (mesmo espírito do app: components/messages). */
const QUICK_REPLIES = [
  'Bom treino hoje! Qualquer dúvida me chama.',
  'Seu treino novo já está liberado no app.',
  'Como você está se sentindo depois do último treino?',
  'Lembre de registrar as cargas no app para eu acompanhar sua evolução.',
  'Não esqueça do check-in da semana no app.',
];

const POLL_MS = 15_000;

function when(iso?: string) {
  if (!iso) return '';
  const d = new Date(iso);
  const diff = Math.round((Date.now() - d.getTime()) / 60000);
  if (diff < 1) return 'agora';
  if (diff < 60) return `${diff} min`;
  if (diff < 1440) return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
}

function dayLabel(iso?: string) {
  if (!iso) return '';
  const d = new Date(iso);
  const y = new Date(Date.now() - 86_400_000);
  if (d.toDateString() === new Date().toDateString()) return 'Hoje';
  if (d.toDateString() === y.toDateString()) return 'Ontem';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long' });
}

const byRecent = (a: Conversation, b: Conversation) => (b.lastMessage?.created_at ?? '').localeCompare(a.lastMessage?.created_at ?? '');

export function MessagesPage() {
  const toast = useToast();
  const { students, refresh } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const studentParam = params.get('studentId');
  const paraParam = params.get('para');
  const bulkMode = paraParam !== null;

  const [convs, setConvs] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [msgs, setMsgs] = useState<ChatMessage[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [bulk, setBulk] = useState<Set<string>>(() => new Set((paraParam ?? '').split(',').filter(Boolean)));
  const threadRef = useRef<HTMLDivElement>(null);

  const selectedId = bulkMode ? null : studentParam;

  const loadConvs = useCallback(async () => {
    try {
      const r = await apiClient.get('/messages');
      setConvs(r.data?.conversations ?? []);
    } catch {
      setConvs([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadConvs();
  }, [loadConvs]);

  // Desktop: sem ?studentId=, abre a conversa mais recente.
  useEffect(() => {
    if (loading || bulkMode || studentParam || !convs.length) return;
    if (window.matchMedia('(min-width: 900px)').matches) {
      const first = convs.toSorted(byRecent)[0];
      setParams((cur) => { const n = new URLSearchParams(cur); n.set('studentId', first.student.id); return n; }, { replace: true });
    }
  }, [loading, bulkMode, studentParam, convs, setParams]);

  const loadMsgs = useCallback(async (sid: string, silent = false) => {
    if (!silent) setLoadingMsgs(true);
    try {
      const r = await apiClient.get(`/messages/${encodeURIComponent(sid)}`);
      setMsgs(r.data?.messages ?? []);
      setConvs((cur) => cur.map((c) => (c.student.id === sid ? { ...c, unreadCount: 0 } : c)));
    } catch (e) {
      if (!silent) {
        setMsgs([]);
        toast.show(apiError(e, 'Não foi possível abrir a conversa.'), 'error');
      }
    } finally {
      if (!silent) setLoadingMsgs(false);
    }
  }, [toast]);

  useEffect(() => {
    if (!selectedId) return;
    void loadMsgs(selectedId);
    const t = window.setInterval(() => {
      if (document.visibilityState === 'visible') void loadMsgs(selectedId, true);
    }, POLL_MS);
    return () => window.clearInterval(t);
  }, [selectedId, loadMsgs]);

  useEffect(() => {
    threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight });
  }, [msgs]);

  const sorted = useMemo(() => {
    const q = query.trim().toLowerCase();
    return convs
      .filter((c) => !q || c.student.name.toLowerCase().includes(q))
      .toSorted((a, b) => b.unreadCount - a.unreadCount || byRecent(a, b));
  }, [convs, query]);

  const selectedConv = convs.find((c) => c.student.id === selectedId) ?? null;
  const row = students.find((s) => s.id === selectedId) ?? null;

  const open = (sid: string) => setParams(new URLSearchParams({ studentId: sid }), { replace: true });
  const closeChat = () => setParams(new URLSearchParams(), { replace: true });
  const startBulk = () => {
    setBulk(new Set());
    setParams(new URLSearchParams({ para: '' }), { replace: true });
  };
  const exitBulk = () => setParams(new URLSearchParams(), { replace: true });
  const toggleBulk = (id: string) =>
    setBulk((cur) => {
      const n = new Set(cur);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const send = async () => {
    const body = text.trim();
    if (!body || sending) return;
    if (bulkMode && !bulk.size) return;
    setSending(true);
    try {
      if (bulkMode) {
        const r = await apiClient.post('/messages/broadcast', { studentIds: [...bulk], text: body });
        toast.show(r.data?.message ?? 'Mensagem enviada.');
        setText('');
        exitBulk();
      } else if (selectedId) {
        const r = await apiClient.post('/messages/send', { studentId: selectedId, text: body });
        const m: ChatMessage = r.data?.chatMessage;
        setMsgs((cur) => [...cur, m]);
        setText('');
      }
      void loadConvs();
      void refresh();
    } catch (e) {
      toast.show(apiError(e, 'Falha ao enviar.'), 'error');
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return (
      <>
        <div className="dc-page-head"><h1 className="dc-page-title">Mensagens</h1></div>
        <SkeletonCard lines={6} />
      </>
    );
  }

  const composer = (
    <div className="ms-compose">
      <div className="fb-quick" role="group" aria-label="Respostas prontas">
        {QUICK_REPLIES.map((q) => (
          <FilterPill key={q} active={false} onClick={() => setText(q)}>
            {q.length > 42 ? `${q.slice(0, 40)}…` : q}
          </FilterPill>
        ))}
      </div>
      <div className="ms-compose__row">
        <label htmlFor="ms-text" className="dc-sr-only">Mensagem</label>
        <textarea
          id="ms-text"
          className="dc-input"
          value={text}
          maxLength={1000}
          placeholder={bulkMode ? `Mensagem para ${bulk.size} aluno(s)…` : 'Escreva uma mensagem…'}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void send();
            }
          }}
        />
        <Button variant="primary" icon={<Send size={15} />} disabled={sending || !text.trim() || (bulkMode && !bulk.size)} onClick={() => void send()}>
          {bulkMode ? `Enviar (${bulk.size})` : 'Enviar'}
        </Button>
      </div>
      <span className="p3-hint">Enter envia · Shift+Enter quebra linha</span>
    </div>
  );

  return (
    <>
      <div className="dc-page-head">
        <div>
          <h1 className="dc-page-title">Mensagens</h1>
          <p className="dc-page-sub">Conversas com seus alunos, respostas prontas e aviso em massa.</p>
        </div>
        {bulkMode ? (
          <Button size="sm" variant="ghost" icon={<X size={14} />} onClick={exitBulk}>Cancelar envio em massa</Button>
        ) : (
          <Button size="sm" icon={<Megaphone size={14} />} onClick={startBulk}>Enviar em massa</Button>
        )}
      </div>

      {convs.length === 0 ? (
        <Card>
          <EmptyState icon={<MessageSquare size={20} />} title="Nenhum aluno vinculado" text="Quando você tiver alunos ativos, as conversas aparecem aqui." action={<Link to="/alunos?novo=1" className={buttonClass('primary')}>Cadastrar aluno</Link>} />
        </Card>
      ) : (
        <div className="ms-grid" data-open={bulkMode || Boolean(selectedId)}>
          <div className="ms-col ms-col--list">
            <Card flush>
              <div style={{ padding: 12, borderBottom: '1px solid var(--dc-border)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                <SearchInput label="Buscar conversa" placeholder="Buscar aluno…" value={query} onChange={(e) => setQuery(e.target.value)} />
                {bulkMode ? (
                  <div className="p3-row">
                    <span className="p3-hint">{bulk.size} selecionado(s)</span>
                    <span className="p3-spacer" />
                    <Button size="sm" variant="ghost" onClick={() => setBulk(bulk.size === sorted.length ? new Set() : new Set(sorted.map((c) => c.student.id)))}>
                      {bulk.size === sorted.length ? 'Limpar' : 'Selecionar todos'}
                    </Button>
                  </div>
                ) : null}
              </div>
              <div className="ms-convs">
                {sorted.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className="ms-conv"
                    aria-current={!bulkMode && c.student.id === selectedId}
                    aria-pressed={bulkMode ? bulk.has(c.student.id) : undefined}
                    onClick={() => (bulkMode ? toggleBulk(c.student.id) : open(c.student.id))}
                  >
                    {bulkMode ? <input type="checkbox" className="dc-check" checked={bulk.has(c.student.id)} readOnly tabIndex={-1} aria-hidden="true" /> : null}
                    <Avatar src={c.student.avatar} name={c.student.name} />
                    <span className="ms-conv__body">
                      <span className="ms-conv__top">
                        <span className="ms-conv__name">{c.student.name}</span>
                        <span className="ms-conv__time">{when(c.lastMessage?.created_at)}</span>
                      </span>
                      <span className="ms-conv__last" style={{ display: 'block' }}>
                        {c.lastMessage ? `${c.lastMessage.sender_role === 'TRAINER' ? 'Você: ' : ''}${c.lastMessage.text}` : 'Sem mensagens ainda'}
                      </span>
                    </span>
                    {c.unreadCount > 0 ? <span className="ms-unread" aria-label={`${c.unreadCount} não lidas`}>{c.unreadCount}</span> : null}
                  </button>
                ))}
              </div>
            </Card>
          </div>

          <div className="ms-col ms-col--chat">
            <Card>
              {bulkMode ? (
                <>
                  <div className="ms-head">
                    <Button size="sm" variant="ghost" iconOnly className="ms-back" aria-label="Voltar" icon={<ArrowLeft size={16} />} onClick={exitBulk} />
                    <Megaphone size={18} color="var(--brand)" />
                    <span className="ms-head__name">Envio em massa</span>
                  </div>
                  <div className="ms-thread">
                    {bulk.size ? (
                      <div className="p3-row">
                        {[...bulk].map((id) => (
                          <Pill key={id} tone="brand">{convs.find((x) => x.student.id === id)?.student.name ?? id}</Pill>
                        ))}
                      </div>
                    ) : (
                      <EmptyState icon={<Megaphone size={20} />} title="Selecione os alunos" text="Marque na lista quem recebe o aviso. Cada aluno recebe a mensagem na própria conversa." />
                    )}
                  </div>
                  {composer}
                </>
              ) : selectedConv ? (
                <>
                  <div className="ms-head">
                    <Button size="sm" variant="ghost" iconOnly className="ms-back" aria-label="Voltar às conversas" icon={<ArrowLeft size={16} />} onClick={closeChat} />
                    <Avatar src={selectedConv.student.avatar} name={selectedConv.student.name} />
                    <div style={{ minWidth: 0 }}>
                      <div className="ms-head__name">{selectedConv.student.name}</div>
                      <div className="p3-hint">{selectedConv.student.main_goal ?? 'Aluno'}</div>
                    </div>
                  </div>
                  <div className="ms-thread" ref={threadRef} aria-live="polite">
                    {loadingMsgs ? (
                      <SkeletonCard lines={4} />
                    ) : msgs.length === 0 ? (
                      <EmptyState icon={<MessageSquareText size={20} />} title="Comece a conversa" text="Use uma resposta pronta abaixo ou escreva a sua." />
                    ) : (
                      msgs.map((m, i) => {
                        const day = dayLabel(m.created_at);
                        const showDay = i === 0 || dayLabel(msgs[i - 1].created_at) !== day;
                        return (
                          <div key={m.id} style={{ display: 'contents' }}>
                            {showDay ? <span className="ms-day">{day}</span> : null}
                            <div className="ms-bubble" data-mine={m.sender_role === 'TRAINER'}>
                              {m.text}
                              <small>{m.created_at ? new Date(m.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : ''}</small>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                  {composer}
                </>
              ) : (
                <EmptyState icon={<MessageSquare size={20} />} title="Escolha uma conversa" text="Selecione um aluno na lista." />
              )}
            </Card>
          </div>

          <div className="ms-col ms-col--ctx">
            <Card>
              {selectedConv && !bulkMode ? (
                <div className="ms-ctx">
                  <div className="ms-ctx__who">
                    <Avatar src={selectedConv.student.avatar} name={selectedConv.student.name} large />
                    <b>{selectedConv.student.name}</b>
                    <span className="p3-hint">{row?.goal || selectedConv.student.main_goal || 'Sem objetivo'}</span>
                    {row?.reasons.length ? (
                      <div className="p3-row" style={{ justifyContent: 'center' }}>
                        {row.reasons.slice(0, 3).map((r) => <Pill key={r.key} tone={r.severity}>{r.label}</Pill>)}
                      </div>
                    ) : null}
                  </div>
                  <div className="ms-ctx__facts">
                    <div className="dc-inner"><span>Treino</span><b>{row?.planName ?? '—'}</b></div>
                    <div className="dc-inner"><span>Vence em</span><b>{row?.daysToExpire == null ? '—' : `${row.daysToExpire} d`}</b></div>
                    <div className="dc-inner"><span>Adesão</span><b>{row?.adherence == null ? '—' : `${row.adherence}%`}</b></div>
                    <div className="dc-inner"><span>Sem treinar</span><b>{row?.daysSinceActivity == null ? '—' : `${row.daysSinceActivity} d`}</b></div>
                  </div>
                  <div className="ms-ctx__links">
                    <Link className={buttonClass('secondary', 'sm')} to={`/alunos/${selectedConv.student.id}`}><User size={14} />Abrir ficha</Link>
                    <Link className={buttonClass('secondary', 'sm')} to={row?.planId ? `/treinos/${row.planId}/editar?studentId=${selectedConv.student.id}` : `/treinos/novo?studentId=${selectedConv.student.id}`}><Dumbbell size={14} />{row?.planId ? 'Editar treino' : 'Montar treino'}</Link>
                    <Link className={buttonClass('secondary', 'sm')} to={`/feedbacks?filtro=all&studentId=${selectedConv.student.id}`}><MessageSquareText size={14} />Feedbacks{row?.pendingFeedbacks ? ` (${row.pendingFeedbacks})` : ''}</Link>
                    <Link className={buttonClass('secondary', 'sm')} to={`/alunos/${selectedConv.student.id}?aba=finance`}><Wallet size={14} />Financeiro</Link>
                  </div>
                </div>
              ) : (
                <>
                  <CardHead title="Contexto" />
                  <p className="p3-hint">{bulkMode ? 'No envio em massa, cada aluno recebe a mensagem individualmente; as respostas chegam na conversa de cada um.' : 'Os dados do aluno aparecem aqui.'}</p>
                </>
              )}
            </Card>
          </div>
        </div>
      )}
    </>
  );
}

export default MessagesPage;
