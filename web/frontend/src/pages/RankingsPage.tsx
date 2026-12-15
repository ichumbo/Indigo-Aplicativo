import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Trophy } from 'lucide-react';
import { apiClient } from '../api/client';
import { Card } from '../components/ui/Card';
import { Avatar } from '../components/ui/Avatar';
import { Bar, FilterPill } from '../components/ui/Pill';
import { Tabs } from '../components/ui/Tabs';
import { EmptyState } from '../components/ui/EmptyState';
import { SearchInput } from '../components/ui/SearchInput';
import { SkeletonCard } from '../components/ui/Skeleton';
import '../styles/phase3.css';

type Metric = 'frequency' | 'evolution';
type Period = 'month' | 'quarter' | 'year';

interface RankingItem {
  studentId: string;
  name: string;
  avatar?: string | null;
  value: number;
  display: string;
  unit: string;
  subtitle?: string;
  position: number;
}

const PERIODS: { id: Period; label: string }[] = [
  { id: 'month', label: '30 dias' },
  { id: 'quarter', label: '3 meses' },
  { id: 'year', label: '12 meses' },
];

export function RankingsPage() {
  const [params, setParams] = useSearchParams();
  const metric: Metric = params.get('metrica') === 'evolucao' ? 'evolution' : 'frequency';
  const period: Period = (PERIODS.some((p) => p.id === params.get('periodo')) ? params.get('periodo') : 'month') as Period;
  const [items, setItems] = useState<RankingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');

  useEffect(() => {
    let alive = true;
    setLoading(true);
    apiClient
      .get('/rankings', { params: { metric, period } })
      .then((r) => alive && setItems(r.data?.items ?? []))
      .catch(() => alive && setItems([]))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [metric, period]);

  const set = (k: string, v: string | null) =>
    setParams((cur) => { const n = new URLSearchParams(cur); if (v === null) n.delete(k); else n.set(k, v); return n; }, { replace: true });

  const max = Math.max(1, ...items.map((i) => i.value));
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? items.filter((i) => i.name.toLowerCase().includes(q)) : items;
  }, [items, query]);
  const podium = query ? [] : items.slice(0, 3).filter((i) => i.value > 0);
  // ordem visual do pódio: 2º, 1º, 3º
  const podiumOrder = [podium[1], podium[0], podium[2]].filter(Boolean) as RankingItem[];

  return (
    <>
      <div className="dc-page-head">
        <div>
          <h1 className="dc-page-title">Rankings</h1>
          <p className="dc-page-sub">{metric === 'frequency' ? 'Quem mais treinou no período (dias com treino registrado no app).' : 'Quem mais evoluiu carga (exercícios com carga em alta no período).'}</p>
        </div>
      </div>

      <div className="dc-toolbar">
        <Tabs<Metric> label="Métrica" value={metric} onChange={(m) => set('metrica', m === 'evolution' ? 'evolucao' : null)} items={[{ id: 'frequency', label: 'Frequência' }, { id: 'evolution', label: 'Evolução' }]} />
        <div className="dc-filters" role="group" aria-label="Período">
          {PERIODS.map((p) => <FilterPill key={p.id} active={period === p.id} onClick={() => set('periodo', p.id === 'month' ? null : p.id)}>{p.label}</FilterPill>)}
        </div>
        <div className="dc-toolbar__search">
          <SearchInput label="Buscar aluno" placeholder="Buscar aluno…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
      </div>

      {loading ? (
        <SkeletonCard lines={6} />
      ) : items.length === 0 ? (
        <Card><EmptyState icon={<Trophy size={20} />} title="Sem alunos vinculados" text="O ranking aparece quando houver alunos ativos." /></Card>
      ) : (
        <>
          {podiumOrder.length ? (
            <div className="rk-podium">
              {podiumOrder.map((i) => (
                <Link key={i.studentId} to={`/alunos/${i.studentId}`} className="rk-place" data-pos={i.position} style={{ color: 'inherit', textDecoration: 'none' }}>
                  <span className="rk-place__pos">{i.position}º</span>
                  <Avatar src={i.avatar} name={i.name} large />
                  <span className="rk-place__name">{i.name}</span>
                  <span className="rk-place__value">{i.display}</span>
                  <span className="p3-hint">{i.unit}</span>
                </Link>
              ))}
            </div>
          ) : null}
          <Card>
            {filtered.map((i) => (
              <Link key={i.studentId} to={`/alunos/${i.studentId}`} className="rk-row">
                <span className="rk-row__pos">{i.position}</span>
                <Avatar src={i.avatar} name={i.name} />
                <span style={{ minWidth: 0 }}>
                  <span className="p3-list-row__title" style={{ display: 'block' }}>{i.name}</span>
                  <span className="p3-list-row__sub">{i.subtitle}</span>
                </span>
                <Bar value={(i.value / max) * 100} label={`${i.name}: ${i.display} ${i.unit}`} />
                <span style={{ textAlign: 'right' }}>
                  <b className="p3-money" style={{ fontSize: 18 }}>{i.display}</b>
                  <span className="p3-hint" style={{ display: 'block' }}>{i.unit}</span>
                </span>
              </Link>
            ))}
            {filtered.length === 0 ? <p className="p3-hint">Nenhum aluno encontrado.</p> : null}
          </Card>
        </>
      )}
    </>
  );
}

export default RankingsPage;
