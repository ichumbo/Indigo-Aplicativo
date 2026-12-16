import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { LineChart } from 'lucide-react';
import { apiClient } from '../api/client';
import { StudentProfile } from '../types';
import { EmptyState } from '../components/ui/EmptyState';
import { SkeletonCard } from '../components/ui/Skeleton';
import { ExerciseThumb } from '../components/ui/ExerciseThumb';
import { buttonClass } from '../components/ui/buttonClass';

function formatDate(dateStr?: string, short = false) {
  if (!dateStr) return '—';
  const d = new Date(/^\d{4}-\d{2}-\d{2}/.test(dateStr) ? `${dateStr.slice(0, 10)}T12:00:00` : dateStr);
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('pt-BR', short ? { day: '2-digit', month: '2-digit' } : { day: '2-digit', month: '2-digit', year: 'numeric' });
}

const n1 = (v: number) => Math.round(v * 10) / 10;
const signed = (v: number, unit: string) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}${unit}`;
const fmt = (v: unknown, unit = '') => (typeof v === 'number' && !isNaN(v) ? `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}${unit}` : '—');

export const EvolutionPage: React.FC = () => {
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [studentId, setStudentId] = useState('');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [loadingStudent, setLoadingStudent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exercise, setExercise] = useState('');

  const fetchEvolution = useCallback(async (id: string) => {
    setLoadingStudent(true);
    setError(null);
    try {
      const res = await apiClient.get(`/evolution/${id}`);
      setData(res.data);
      setExercise(Object.keys(res.data.loadProgression || {})[0] || '');
    } catch {
      setData(null);
      setError('Não foi possível carregar a evolução deste aluno.');
    } finally {
      setLoadingStudent(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const res = await apiClient.get('/students');
        const list: StudentProfile[] = res.data.students || [];
        setStudents(list);
        if (list[0]) {
          setStudentId(list[0].id);
          await fetchEvolution(list[0].id);
        }
      } catch {
        setError('Não foi possível carregar os alunos.');
      } finally {
        setLoading(false);
      }
    })();
  }, [fetchEvolution]);

  const changeStudent = (id: string) => {
    setStudentId(id);
    void fetchEvolution(id);
  };

  if (loading) {
    return (
      <div className="sc-page">
        <SkeletonCard lines={2} />
        <SkeletonCard lines={6} />
      </div>
    );
  }

  if (students.length === 0) {
    return (
      <div className="sc-page">
        <div className="dc-page-head"><div><h1 className="dc-page-title">Evolução</h1></div></div>
        <EmptyState icon={<LineChart size={20} />} title="Nenhum aluno ainda" text="Cadastre alunos para acompanhar carga e composição corporal." action={<Link to="/alunos" className={buttonClass('primary')}>Ver alunos</Link>} />
      </div>
    );
  }

  const progression: Record<string, any[]> = data?.loadProgression || {};
  const exercises = Object.keys(progression);
  const sets: any[] = exercise ? progression[exercise] || [] : [];
  const body: any[] = data?.bodyEvolution || [];

  const firstLoad = sets[0]?.load || 0;
  const lastLoad = sets[sets.length - 1]?.load || 0;
  const lastReps = sets[sets.length - 1]?.reps || 0;
  const loadDelta = n1(lastLoad - firstLoad);
  const loadPct = firstLoad > 0 ? Math.round(((lastLoad - firstLoad) / firstLoad) * 100) : 0;
  const oneRm = lastLoad > 0 ? n1(lastLoad * (1 + (lastReps || 6) / 30)) : 0;
  const maxLoad = sets.reduce((m, s) => Math.max(m, s.load || 0), 1);

  const firstBody = body[0] || {};
  const lastBody = body[body.length - 1] || {};
  const weightDiff = firstBody.weightKg && lastBody.weightKg ? n1(lastBody.weightKg - firstBody.weightKg) : 0;
  const fatDiff = firstBody.bodyFatPercent && lastBody.bodyFatPercent ? n1(lastBody.bodyFatPercent - firstBody.bodyFatPercent) : 0;

  return (
    <div className="sc-page" aria-busy={loadingStudent}>
      <div className="dc-page-head" data-tour="evolution.head">
        <div>
          <h1 className="dc-page-title">Evolução</h1>
          <p className="dc-page-sub">Carga por exercício registrada no app e composição corporal das avaliações.</p>
        </div>
        <div className="dc-field ev-student">
          <label htmlFor="ev-student" className="dc-sr-only">Aluno</label>
          <select id="ev-student" className="dc-input" value={studentId} onChange={(e) => changeStudent(e.target.value)}>
            {students.map((s) => (
              <option key={s.id} value={s.id}>{s.full_name}</option>
            ))}
          </select>
        </div>
      </div>

      {error ? <div className="sc-error" role="alert"><p>{error}</p></div> : null}

      <dl className="sc-metrics">
        <div><dt>Carga atual</dt><dd className="dc-num">{lastLoad ? fmt(lastLoad) : '—'}<small> kg</small></dd></div>
        <div><dt>Ganho de carga</dt><dd className="dc-num">{sets.length ? signed(loadDelta, '') : '—'}<small> kg{sets.length ? ` · ${signed(loadPct, '%')}` : ''}</small></dd></div>
        <div><dt>Peso corporal</dt><dd className="dc-num">{fmt(lastBody.weightKg)}<small> kg{weightDiff ? ` · ${signed(weightDiff, '')}` : ''}</small></dd></div>
        <div><dt>Gordura</dt><dd className="dc-num">{fmt(lastBody.bodyFatPercent)}<small> %{fatDiff ? ` · ${signed(fatDiff, '')}` : ''}</small></dd></div>
      </dl>

      <section className="ev-sec" aria-labelledby="ev-load">
        <div className="hm-sec__head">
          <h2 className="hm-sec__title" id="ev-load">Progressão de carga</h2>
        </div>
        {exercises.length === 0 ? (
          <p className="hm-muted">Nenhuma série registrada ainda. As séries que o aluno fizer no app aparecem aqui.</p>
        ) : (
          <div className="ev-load">
            <ul className="ev-ex" aria-label="Exercícios">
              {exercises.map((ex) => (
                <li key={ex}>
                  <button type="button" aria-pressed={exercise === ex} onClick={() => setExercise(ex)}>
                    <ExerciseThumb name={ex} size={32} />
                    <span>{ex}</span>
                    <small className="dc-num">{(progression[ex] || []).length}</small>
                  </button>
                </li>
              ))}
            </ul>
            <div className="ev-chart-wrap">
              <p className="ev-chart__title">{exercise}</p>
              <div className="ev-chart" role="img" aria-label={`Carga de ${exercise} por sessão, de ${firstLoad} a ${lastLoad} kg`}>
                {sets.map((s, i) => {
                  const h = Math.max(8, Math.round(((s.load || 0) / maxLoad) * 100));
                  return (
                    <div key={i} className="ev-bar" data-last={i === sets.length - 1}>
                      <span className="ev-bar__val dc-num">{fmt(s.load)}</span>
                      <span className="ev-bar__col" style={{ height: `${h}%` }} />
                      <span className="ev-bar__date dc-num">{s.date ? formatDate(s.date, true) : `S${i + 1}`}</span>
                    </div>
                  );
                })}
              </div>
              <dl className="sc-kv ev-kv">
                <div><dt>Última carga</dt><dd className="dc-num">{fmt(lastLoad, ' kg')}</dd></div>
                <div><dt>Repetições</dt><dd className="dc-num">{lastReps}</dd></div>
                <div><dt>Evolução</dt><dd className="dc-num">{signed(loadDelta, ' kg')}</dd></div>
                <div><dt>1RM estimado</dt><dd className="dc-num">≈ {fmt(oneRm, ' kg')}</dd></div>
              </dl>
            </div>
          </div>
        )}
      </section>

      <section className="ev-sec" aria-labelledby="ev-body">
        <div className="hm-sec__head">
          <h2 className="hm-sec__title" id="ev-body">Composição corporal</h2>
          <Link to={`/avaliacoes?studentId=${studentId}`} className="hm-link">Avaliações</Link>
        </div>
        {body.length === 0 ? (
          <p className="hm-muted">Registre avaliações físicas para ver a curva de composição corporal.</p>
        ) : (
          <div className="dc-table-wrap">
            <table className="dc-table ev-table">
              <thead>
                <tr>
                  <th>Data</th>
                  <th className="sc-r">Peso</th>
                  <th className="sc-r">Gordura</th>
                  <th className="sc-r">Variação</th>
                  <th className="sc-r">Massa magra</th>
                </tr>
              </thead>
              <tbody>
                {body.map((b, i) => {
                  const prev = i > 0 ? body[i - 1] : null;
                  const d = prev && b.bodyFatPercent && prev.bodyFatPercent ? n1(b.bodyFatPercent - prev.bodyFatPercent) : 0;
                  return (
                    <tr key={i}>
                      <td className="dc-num sc-strong">{formatDate(b.date)}</td>
                      <td className="sc-r dc-num">{fmt(b.weightKg, ' kg')}</td>
                      <td className="sc-r dc-num">{fmt(b.bodyFatPercent, '%')}</td>
                      <td className="sc-r dc-num ev-delta" data-dir={d < 0 ? 'down' : d > 0 ? 'up' : 'flat'}>{prev ? signed(d, ' p.p.') : '—'}</td>
                      <td className="sc-r dc-num">{fmt(b.leanMassKg, ' kg')}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

export default EvolutionPage;
