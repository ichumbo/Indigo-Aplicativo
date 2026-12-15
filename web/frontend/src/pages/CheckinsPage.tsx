import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CircleCheckBig, MessageSquare, Percent, UserX } from 'lucide-react';
import { apiClient } from '../api/client';
import { Card, CardHead } from '../components/ui/Card';
import { Avatar } from '../components/ui/Avatar';
import { EmptyState } from '../components/ui/EmptyState';
import { FilterPill, Pill } from '../components/ui/Pill';
import { StatTile } from '../components/ui/StatTile';
import { SkeletonCard } from '../components/ui/Skeleton';
import { buttonClass } from '../components/ui/buttonClass';
import { AlertPills, CheckinCard, Scores, weekRangeLabel, type CheckinsResponse } from '../checkins/shared';
import '../styles/workouts.css';
import '../styles/phase3.css';

type Filter = 'all' | 'alerts' | 'pending';

export function CheckinsPage() {
  const [params, setParams] = useSearchParams();
  const filter = (['alerts', 'pending'].includes(params.get('filtro') ?? '') ? params.get('filtro') : 'all') as Filter;
  const selectedId = params.get('studentId');
  const [data, setData] = useState<CheckinsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    apiClient
      .get('/checkins', { params: { weeks: 12 } })
      .then((r) => alive && setData(r.data))
      .catch(() => alive && setData(null))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  const rows = useMemo(() => {
    const list = data?.students ?? [];
    const f = list.filter((s) => (filter === 'alerts' ? s.alerts.length > 0 : filter === 'pending' ? !s.answeredThisWeek : true));
    return f.toSorted((a, b) => b.alerts.length - a.alerts.length || Number(a.answeredThisWeek) - Number(b.answeredThisWeek) || a.studentName.localeCompare(b.studentName));
  }, [data, filter]);

  const selected = data?.students.find((s) => s.studentId === selectedId) ?? rows[0] ?? null;
  const set = (k: string, v: string | null) =>
    setParams((cur) => { const n = new URLSearchParams(cur); if (v === null) n.delete(k); else n.set(k, v); return n; }, { replace: true });

  if (loading) return <SkeletonCard lines={6} />;

  const s = data?.summary;
  const pendingIds = (data?.students ?? []).filter((x) => !x.answeredThisWeek).map((x) => x.studentId);

  return (
    <>
      <div className="dc-page-head">
        <div>
          <h1 className="dc-page-title">Check-ins</h1>
          <p className="dc-page-sub">Check-in semanal dos alunos (sono, energia, estresse, dor, dieta e treino). {data ? `Semana ${weekRangeLabel(data.currentWeek)}.` : ''}</p>
        </div>
        {pendingIds.length ? (
          <Link className={buttonClass('secondary', 'sm')} to={`/mensagens?para=${pendingIds.join(',')}`}>
            <MessageSquare size={14} />Lembrar quem não respondeu ({pendingIds.length})
          </Link>
        ) : null}
      </div>

      {!data || data.students.length === 0 ? (
        <Card>
          <EmptyState icon={<CircleCheckBig size={20} />} title="Sem alunos vinculados" text="Os check-ins chegam aqui quando seus alunos respondem no app (domingo e segunda)." />
        </Card>
      ) : (
        <>
          <div className="p3-stats">
            <StatTile label="Taxa de resposta" value={`${s?.responseRate ?? 0}%`} hint="nesta semana" icon={<Percent size={16} />} />
            <StatTile label="Responderam" value={`${s?.answered ?? 0}/${s?.students ?? 0}`} icon={<CircleCheckBig size={16} />} tone="success" />
            <StatTile label="Alertas" value={s?.alerts ?? 0} hint="dor, sono, estresse, energia" icon={<AlertTriangle size={16} />} tone="danger" onClick={() => set('filtro', 'alerts')} />
            <StatTile label="Sem resposta" value={pendingIds.length} icon={<UserX size={16} />} tone="warning" onClick={() => set('filtro', 'pending')} />
          </div>

          <div className="dc-filters" role="group" aria-label="Filtros" style={{ marginBottom: 14 }}>
            <FilterPill active={filter === 'all'} onClick={() => set('filtro', null)}>Todos</FilterPill>
            <FilterPill active={filter === 'alerts'} onClick={() => set('filtro', 'alerts')}>Com alerta</FilterPill>
            <FilterPill active={filter === 'pending'} onClick={() => set('filtro', 'pending')}>Sem resposta</FilterPill>
          </div>

          <div className="fb-grid">
            <Card flush>
              <div className="fb-list">
                {rows.length === 0 ? <p className="p3-hint" style={{ padding: 16 }}>Ninguém neste filtro.</p> : null}
                {rows.map((r) => (
                  <button key={r.studentId} type="button" className="fb-item" aria-current={selected?.studentId === r.studentId} onClick={() => set('studentId', r.studentId)}>
                    <Avatar src={r.avatar} name={r.studentName} />
                    <div className="fb-item__body">
                      <div className="fb-item__top">
                        <span className="fb-item__name">{r.studentName}</span>
                        <span className="fb-item__time">{r.latest ? weekRangeLabel(r.latest.weekKey) : 'nunca'}</span>
                      </div>
                      <div className="fb-item__tags">
                        {r.answeredThisWeek ? <Pill tone="success">Respondeu</Pill> : <Pill tone="warning">Pendente</Pill>}
                        {r.alerts.length ? <Pill tone="danger" dot>{r.alerts.length} alerta(s)</Pill> : null}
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
                    title={<span style={{ display: 'flex', alignItems: 'center', gap: 10 }}><Avatar src={selected.avatar} name={selected.studentName} />{selected.studentName}</span>}
                    action={<Link className={buttonClass('ghost', 'sm')} to={`/alunos/${selected.studentId}?aba=checkins`}>Abrir ficha</Link>}
                  />
                  {selected.latest ? (
                    <div className="p3-form">
                      <AlertPills alerts={selected.alerts} />
                      <CheckinCard c={selected.latest} />
                      {selected.previous ? (
                        <>
                          <span className="wk-apply__label" style={{ margin: 0 }}>Semana anterior</span>
                          <Scores c={selected.previous} />
                        </>
                      ) : null}
                      <div className="p3-row">
                        <Link className={buttonClass('secondary', 'sm')} to={`/mensagens?studentId=${selected.studentId}`}><MessageSquare size={14} />Mensagem</Link>
                        {selected.alerts.some((a) => a.metric === 'pain') ? <Link className={buttonClass('secondary', 'sm')} to={`/feedbacks?filtro=pain&studentId=${selected.studentId}`}>Ver relatos de dor</Link> : null}
                      </div>
                    </div>
                  ) : (
                    <EmptyState title="Nenhum check-in ainda" text="O aluno ainda não respondeu nenhum check-in semanal." action={<Link className={buttonClass('secondary', 'sm')} to={`/mensagens?studentId=${selected.studentId}`}>Enviar lembrete</Link>} />
                  )}
                </Card>
                {selected.history.length > 1 ? (
                  <Card>
                    <CardHead title="Histórico" />
                    <div className="p3-form">
                      {selected.history.toReversed().slice(1, 6).map((c) => <CheckinCard key={c.id} c={c} />)}
                    </div>
                  </Card>
                ) : null}
              </div>
            ) : null}
          </div>
        </>
      )}
    </>
  );
}

export default CheckinsPage;
