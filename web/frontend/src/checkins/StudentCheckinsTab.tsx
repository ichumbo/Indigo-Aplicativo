import { useEffect, useState } from 'react';
import { CircleCheckBig } from 'lucide-react';
import { apiClient } from '../api/client';
import { Card, CardHead } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { SkeletonCard } from '../components/ui/Skeleton';
import { AlertPills, CheckinCard, weekRangeLabel, type CheckinsResponse, type StudentCheckins } from './shared';
import '../styles/phase3.css';

/** Aba "Check-ins" da ficha do aluno. */
export function StudentCheckinsTab({ studentId }: { studentId: string }) {
  const [data, setData] = useState<StudentCheckins | null>(null);
  const [week, setWeek] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    apiClient
      .get<CheckinsResponse>('/checkins', { params: { studentId, weeks: 26 } })
      .then((r) => {
        if (!alive) return;
        setData(r.data.students[0] ?? null);
        setWeek(r.data.currentWeek);
      })
      .catch(() => alive && setData(null))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [studentId]);

  if (loading) return <SkeletonCard lines={4} />;
  if (!data?.history.length) {
    return (
      <Card>
        <EmptyState icon={<CircleCheckBig size={20} />} title="Nenhum check-in ainda" text="O aluno responde o check-in semanal no app (domingo e segunda). Os dados aparecem aqui." />
      </Card>
    );
  }
  const weeks = data.history.map((c) => c.weekKey);
  return (
    <div className="p3-col">
      <Card>
        <CardHead title={`Check-ins · ${data.answeredThisWeek ? 'respondeu esta semana' : `pendente na semana ${weekRangeLabel(week)}`}`} icon={<CircleCheckBig size={16} />} />
        <div className="p3-form">
          <AlertPills alerts={data.alerts} />
          {data.latest ? <CheckinCard c={data.latest} /> : null}
          <span className="p3-hint">{weeks.length} semana(s) respondida(s) nas últimas 26.</span>
        </div>
      </Card>
      <Card>
        <CardHead title="Histórico" />
        <div className="p3-form">
          {data.history.toReversed().slice(1).map((c) => <CheckinCard key={c.id} c={c} />)}
          {data.history.length === 1 ? <p className="p3-hint">Só há o check-in mais recente.</p> : null}
        </div>
      </Card>
    </div>
  );
}
