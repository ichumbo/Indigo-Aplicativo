import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCheck, UserPlus, RotateCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useWorkspace } from '../workspace/WorkspaceContext';
import { countReason, relativeDays } from '../workspace/derive';
import { primaryAction, SEVERITY_TONE } from '../workspace/actions';
import { todayKey } from '../components/shell/useCounters';
import { Button } from '../components/ui/Button';
import { buttonClass } from '../components/ui/buttonClass';
import { Bar } from '../components/ui/Pill';
import { Avatar } from '../components/ui/Avatar';
import { SkeletonCard, Skeleton } from '../components/ui/Skeleton';

const ATTENTION_MAX = 5;

const dayFmt = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });

function greeting(h: number) {
  if (h < 12) return 'Bom dia';
  if (h < 18) return 'Boa tarde';
  return 'Boa noite';
}

export function HomePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { students, stats, agenda, loading, error, refresh, refreshing } = useWorkspace();
  const now = new Date();

  const today = useMemo(() => {
    const feedback = countReason(students, 'feedback');
    const reassess = countReason(students, 'reassess');
    const expiring = countReason(students, 'expiring') + countReason(students, 'expired') + countReason(students, 'no-workout');
    const absent = countReason(students, 'absent');
    const urgent = students.filter((s) => s.reasons.some((r) => r.severity === 'danger')).length;
    const active = students.filter((s) => s.active).length;
    return { feedback, reassess, expiring, absent, urgent, active, total: feedback + reassess + expiring + absent };
  }, [students]);

  const { attention, attentionTotal } = useMemo(() => {
    const all = students.filter((s) => s.reasons.length > 0).toSorted((a, b) => b.priority - a.priority);
    return { attention: all.slice(0, ATTENTION_MAX), attentionTotal: all.length };
  }, [students]);

  const recent = useMemo(
    () => students.filter((s) => s.lastActivityAt).toSorted((a, b) => (a.daysSinceActivity ?? 999) - (b.daysSinceActivity ?? 999)).slice(0, 4),
    [students],
  );

  const agendaToday = useMemo(() => {
    const key = todayKey();
    const sorted = agenda.toSorted((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
    const todays = sorted.filter((e) => e.date === key);
    return { todays, upcoming: todays.length ? [] : sorted.filter((e) => e.date > key).slice(0, 3) };
  }, [agenda]);

  // Fonte principal: /dashboard (média real no backend); fallback: média local dos alunos ativos.
  const serverAdherence = stats?.averageAdherence ?? null;
  const adherence = useMemo(() => {
    if (serverAdherence !== null) return serverAdherence;
    const vals = students.flatMap((s) => (s.adherence !== null && s.active ? [s.adherence] : []));
    return vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
  }, [students, serverAdherence]);

  if (loading) return <HomeSkeleton />;

  const firstName = (user?.name ?? '').split(' ')[0];
  const blocks = [
    { id: 'feedback', label: 'Feedbacks', hint: 'para responder', value: today.feedback },
    { id: 'reassess', label: 'Reavaliações', hint: 'no prazo', value: today.reassess },
    { id: 'expiring', label: 'Treinos', hint: 'vencendo ou sem ficha', value: today.expiring },
    { id: 'absent', label: 'Parados', hint: 'sem treinar há 7+ dias', value: today.absent },
  ];
  const summary =
    today.total === 0
      ? 'Nada pendente. Bom momento para revisar treinos.'
      : today.urgent > 0
        ? `${today.urgent} ${today.urgent === 1 ? 'aluno precisa' : 'alunos precisam'} de você primeiro.`
        : `${today.total} ${today.total === 1 ? 'item' : 'itens'} para acompanhar, nenhum urgente.`;

  return (
    <>
      <header className="hm-head" data-tour="dashboard.head">
        <div>
          <p className="hm-date">{dayFmt.format(now)}</p>
          <h1 className="dc-page-title">
            {greeting(now.getHours())}
            {firstName ? `, ${firstName}` : ''}
          </h1>
          <p className="dc-page-sub">{summary}</p>
        </div>
        <Button icon={<UserPlus size={16} />} data-tour="dashboard.new-student" onClick={() => navigate('/alunos?novo=1')}>
          Novo aluno
        </Button>
      </header>

      {error ? (
        <div className="dc-retry hm-error" role="alert">
          <p className="dc-form-error" style={{ margin: 0 }}>{error} Os dados podem estar desatualizados.</p>
          <Button size="sm" icon={<RotateCw size={14} />} onClick={() => void refresh()} disabled={refreshing}>
            {refreshing ? 'Tentando…' : 'Tentar de novo'}
          </Button>
        </div>
      ) : null}

      <nav className="hm-kpis" aria-label="Pendências de hoje">
        {blocks.map((b) => (
          <button key={b.id} type="button" className="hm-kpi" data-zero={b.value === 0} onClick={() => navigate(`/alunos?filtro=${b.id}`)} aria-label={`${b.label} ${b.hint}: ${b.value}`}>
            <span className="hm-kpi__label">{b.label}</span>
            <b className="hm-kpi__value dc-num">{b.value}</b>
            <span className="hm-kpi__hint">{b.hint}</span>
          </button>
        ))}
      </nav>

      <div className="hm-grid">
        <section className="hm-sec hm-queue" aria-labelledby="hm-queue-t">
          <header className="hm-sec__head">
            <h2 id="hm-queue-t" className="hm-sec__title">
              Fila de hoje <span className="dc-num">{attentionTotal}</span>
            </h2>
            {attentionTotal > 0 ? (
              <Link to="/alunos?filtro=attention" className="hm-link">
                {attentionTotal > ATTENTION_MAX ? `Ver os ${attentionTotal}` : 'Abrir na lista'}
              </Link>
            ) : null}
          </header>
          {attention.length === 0 ? (
            <div className="hm-empty">
              <CheckCheck size={18} aria-hidden="true" />
              <div>
                <p>Ninguém esperando por você.</p>
                <span>Quando um aluno mandar feedback, vencer treino ou parar de treinar, ele aparece aqui.</span>
              </div>
            </div>
          ) : (
            <ul className="hm-rows">
              {attention.map((s) => {
                const action = primaryAction(s);
                return (
                  <li className="hm-row" key={s.id}>
                    <Avatar src={s.avatar} name={s.name} large />
                    <div style={{ minWidth: 0 }}>
                      <Link className="hm-row__name" to={`/alunos/${s.id}`}>{s.name}</Link>
                      <p className="hm-row__why">
                        {s.reasons.slice(0, 3).map((r, i) => (
                          <span key={r.key} data-tone={SEVERITY_TONE[r.severity]}>
                            {i > 0 ? ' · ' : ''}
                            {r.label}
                          </span>
                        ))}
                      </p>
                    </div>
                    <Link to={action.to} className={buttonClass('secondary', 'sm')}>
                      {action.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <aside className="hm-side">
          <section className="hm-sec" aria-labelledby="hm-agenda-t">
            <header className="hm-sec__head">
              <h2 id="hm-agenda-t" className="hm-sec__title">Agenda</h2>
              <Link to="/agenda" className="hm-link">Abrir</Link>
            </header>
            {agendaToday.todays.length === 0 ? (
              <>
                <p className="hm-muted">Nada marcado hoje.{agendaToday.upcoming.length ? ' Próximos:' : ''}</p>
                {agendaToday.upcoming.map((e) => (
                  <div className="dc-agenda-item" key={e.id}>
                    <time className="dc-faint dc-num" style={{ fontSize: 12 }}>{e.date.slice(8, 10)}/{e.date.slice(5, 7)}</time>
                    <div style={{ minWidth: 0 }}>
                      <p className="dc-agenda-item__title">{e.title}</p>
                      <p className="dc-agenda-item__sub">{e.time} · {e.studentName}</p>
                    </div>
                  </div>
                ))}
              </>
            ) : (
              agendaToday.todays.map((e) => (
                <div className="dc-agenda-item" key={e.id}>
                  <time className="dc-num">{e.time}</time>
                  <div style={{ minWidth: 0 }}>
                    <p className="dc-agenda-item__title">{e.title}</p>
                    <p className="dc-agenda-item__sub">{e.studentName}</p>
                  </div>
                </div>
              ))
            )}
          </section>

          <section className="hm-sec" aria-labelledby="hm-cart-t">
            <header className="hm-sec__head">
              <h2 id="hm-cart-t" className="hm-sec__title">Carteira</h2>
            </header>
            <dl className="hm-dl">
              <div>
                <dt>Adesão média</dt>
                <dd className="dc-num">{adherence === null ? '—' : `${adherence}%`}</dd>
              </div>
              {adherence !== null ? <Bar value={adherence} label="Adesão média" /> : null}
              <div>
                <dt>Alunos ativos</dt>
                <dd className="dc-num">
                  {today.active}
                  <small> de {students.length}</small>
                </dd>
              </div>
              <div>
                <dt>Treinos ativos</dt>
                <dd className="dc-num">
                  {stats?.activePlans ?? 0}
                  {stats?.expiringPlans ? <small> · {stats.expiringPlans} vencendo</small> : null}
                </dd>
              </div>
              <div>
                <dt>Avaliações (30 dias)</dt>
                <dd className="dc-num">{stats?.recentAssessments ?? 0}</dd>
              </div>
              <div>
                <dt>Alertas de dor (semana)</dt>
                <dd className="dc-num" data-alert={(stats?.painAlerts ?? 0) > 0}>{stats?.painAlerts ?? 0}</dd>
              </div>
            </dl>
          </section>

          <section className="hm-sec" aria-labelledby="hm-act-t">
            <header className="hm-sec__head">
              <h2 id="hm-act-t" className="hm-sec__title">Último treino registrado</h2>
            </header>
            {recent.length === 0 ? <p className="hm-muted">Nenhum aluno registrou treino ainda.</p> : null}
            {recent.map((s) => (
              <div className="dc-agenda-item" key={s.id} style={{ gridTemplateColumns: '32px minmax(0,1fr) auto' }}>
                <Avatar src={s.avatar} name={s.name} />
                <Link to={`/alunos/${s.id}`} className="dc-agenda-item__title" style={{ color: 'inherit', textDecoration: 'none' }}>{s.name}</Link>
                <span className="dc-faint" style={{ fontSize: 12 }}>{relativeDays(s.daysSinceActivity)}</span>
              </div>
            ))}
          </section>
        </aside>
      </div>
    </>
  );
}

function HomeSkeleton() {
  return (
    <div role="status" aria-live="polite">
      <span className="dc-sr-only">Carregando seu dia…</span>
      <div className="dc-page-head">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <Skeleton width={240} height={28} radius={10} />
          <Skeleton width={260} height={14} />
        </div>
      </div>
      <div className="dc-home">
        <div className="dc-home__col">
          <SkeletonCard lines={4} height={300} />
          <SkeletonCard lines={5} height={280} />
        </div>
        <div className="dc-home__col">
          <SkeletonCard lines={3} height={160} />
          <SkeletonCard lines={4} height={220} />
        </div>
      </div>
    </div>
  );
}
