import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { HeartPulse, Plus, Trash2, X } from 'lucide-react';
import { apiClient } from '../api/client';
import { StudentProfile } from '../types';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Overlay';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { EmptyState } from '../components/ui/EmptyState';
import { Pill } from '../components/ui/Pill';
import { SearchInput } from '../components/ui/SearchInput';
import { SkeletonCard } from '../components/ui/Skeleton';

interface DayPrescription {
  id: string;
  dayOfWeek: string;
  intervalsCount: number;
  activeDurationMinutes: number;
  activeSpeedKmh: number;
  pauseDurationMinutes: number;
  pauseSpeedKmh: number;
  totalVolumeMinutes: number;
  description: string;
}

const WEEK_DAYS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

const INITIAL_DAYS: DayPrescription[] = [
  { id: 'dp-1', dayOfWeek: 'Segunda', intervalsCount: 4, activeDurationMinutes: 3, activeSpeedKmh: 5.6, pauseDurationMinutes: 2, pauseSpeedKmh: 3.0, totalVolumeMinutes: 20, description: '4x 3 min a 5,6 km/h + 2 min de pausa ativa a 3,0 km/h (20 min)' },
  { id: 'dp-2', dayOfWeek: 'Quarta', intervalsCount: 5, activeDurationMinutes: 3, activeSpeedKmh: 6.0, pauseDurationMinutes: 2, pauseSpeedKmh: 3.2, totalVolumeMinutes: 25, description: '5x 3 min a 6,0 km/h + 2 min de pausa ativa a 3,2 km/h (25 min)' },
];

function formatDate(dateStr?: string) {
  if (!dateStr) return '—';
  const d = new Date(/^\d{4}-\d{2}-\d{2}/.test(dateStr) ? `${dateStr.slice(0, 10)}T12:00:00` : dateStr);
  return isNaN(d.getTime()) ? dateStr : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

const fmt = (v: unknown, unit = '') => {
  const n = typeof v === 'number' ? v : Number(v);
  return v === undefined || v === null || v === '' || isNaN(n) ? '—' : `${n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}${unit}`;
};

export const ProtocolsPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const preselected = searchParams.get('student_id') || '';

  const [protocols, setProtocols] = useState<any[]>([]);
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [studentFilter, setStudentFilter] = useState(preselected);
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [studentId, setStudentId] = useState(preselected);
  const [title, setTitle] = useState('Protocolo aeróbio e Conconi');
  const [protocolDate, setProtocolDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [warmupText, setWarmupText] = useState('5 min de aquecimento na esteira, 4 a 6 km/h (progressivo)');
  const [deflectionHR, setDeflectionHR] = useState(156);
  const [deflectionSpeed, setDeflectionSpeed] = useState(6.5);
  const [maxHR, setMaxHR] = useState(172);
  const [vo2Max, setVo2Max] = useState(42.5);
  const [days, setDays] = useState<DayPrescription[]>(INITIAL_DAYS);
  const [generalNotes, setGeneralNotes] = useState('O protocolo será atualizado a cada duas semanas, desde que cada treino seja feito duas vezes.');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [toDelete, setToDelete] = useState<any | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const fetchProtocols = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const params = new URLSearchParams();
      if (studentFilter) params.append('student_id', studentFilter);
      const [protoRes, stdRes] = await Promise.all([apiClient.get(`/protocols?${params.toString()}`), apiClient.get('/students')]);
      const list: StudentProfile[] = stdRes.data.students || [];
      setProtocols(protoRes.data.protocols || []);
      setStudents(list);
      setStudentId((cur) => cur || list[0]?.id || '');
    } catch {
      setLoadError('Não foi possível carregar os protocolos. Tente de novo.');
    } finally {
      setLoading(false);
    }
  }, [studentFilter]);

  useEffect(() => {
    void fetchProtocols();
  }, [fetchProtocols]);

  const addDay = (dayName: string) => {
    setDays((cur) => [
      ...cur,
      { id: `dp-${Date.now()}`, dayOfWeek: dayName, intervalsCount: 4, activeDurationMinutes: 3, activeSpeedKmh: 5.8, pauseDurationMinutes: 2, pauseSpeedKmh: 3.0, totalVolumeMinutes: 20, description: '4x 3 min a 5,8 km/h + 2 min de pausa a 3,0 km/h' },
    ]);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentId) {
      setFormError('Selecione o aluno.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      await apiClient.post('/protocols', {
        student_id: studentId,
        title,
        type: 'aerobio',
        protocol_date: protocolDate,
        warmup_text: warmupText,
        conconi_test_result: {
          environment: 'esteira',
          deflectionHeartRate: deflectionHR,
          deflectionSpeedKmh: deflectionSpeed,
          maxHeartRate: maxHR,
          vo2MaxEstimate: vo2Max,
          zones: {
            z1Recovery: '105 a 125 bpm (< 5.0 km/h)',
            z2Aerobic: '126 a 145 bpm (5.0 a 6.0 km/h)',
            z3Threshold: '146 a 156 bpm (6.0 a 6.5 km/h)',
            z4Vo2Max: '157 a 166 bpm (6.6 a 7.5 km/h)',
            z5Anaerobic: '> 167 bpm (> 7.5 km/h)',
          },
        },
        days_prescription: days,
        general_notes: generalNotes,
        status: 'ativo',
      });
      setModalOpen(false);
      void fetchProtocols();
    } catch (err: any) {
      setFormError(err.response?.data?.message || 'Não foi possível salvar o protocolo. Tente de novo.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await apiClient.delete(`/protocols/${toDelete.id}`);
      setProtocols((cur) => cur.filter((p) => p.id !== toDelete.id));
      setToDelete(null);
    } catch {
      setDeleteError('Não foi possível excluir o protocolo. Tente de novo.');
    } finally {
      setDeleting(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return protocols;
    return protocols.filter((p) => `${p.title || ''} ${p.student_name || ''} ${p.general_notes || ''}`.toLowerCase().includes(q));
  }, [protocols, search]);

  const stats = useMemo(() => {
    const ids = new Set<string>();
    let hr = 0, hrn = 0, vo = 0, von = 0;
    for (const p of protocols) {
      if (p.student_id) ids.add(p.student_id);
      const c = p.conconi_test_result || {};
      if (Number(c.deflectionHeartRate)) { hr += Number(c.deflectionHeartRate); hrn++; }
      if (Number(c.vo2MaxEstimate)) { vo += Number(c.vo2MaxEstimate); von++; }
    }
    return { students: ids.size, hr: hrn ? Math.round(hr / hrn) : undefined, vo: von ? vo / von : undefined };
  }, [protocols]);

  return (
    <div className="sc-page">
      <div className="dc-page-head">
        <div>
          <h1 className="dc-page-title">Protocolos aeróbios</h1>
          <p className="dc-page-sub">Teste de Conconi, zonas de frequência cardíaca e prescrição semanal. O aluno vê no app.</p>
        </div>
        <Button variant="primary" icon={<Plus size={16} />} data-tour="protocols.new" onClick={() => { setFormError(null); setModalOpen(true); }}>
          Novo protocolo
        </Button>
      </div>

      <dl className="sc-metrics">
        <div><dt>Protocolos</dt><dd className="dc-num">{protocols.length}</dd></div>
        <div><dt>Alunos com protocolo</dt><dd className="dc-num">{stats.students}</dd></div>
        <div><dt>FC de limiar média</dt><dd className="dc-num">{fmt(stats.hr)}<small> bpm</small></dd></div>
        <div><dt>VO₂ máx médio</dt><dd className="dc-num">{fmt(stats.vo)}<small> mL/kg/min</small></dd></div>
      </dl>

      <div className="dc-toolbar sc-toolbar">
        <SearchInput className="dc-toolbar__search" label="Buscar protocolos" placeholder="Buscar por protocolo, aluno ou observação" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className="dc-input sc-select" aria-label="Filtrar por aluno" value={studentFilter} onChange={(e) => setStudentFilter(e.target.value)}>
          <option value="">Todos os alunos</option>
          {students.map((s) => (
            <option key={s.id} value={s.id}>{s.full_name}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="sc-grid">
          <SkeletonCard lines={4} />
          <SkeletonCard lines={4} />
        </div>
      ) : loadError ? (
        <div className="sc-error" role="alert">
          <p>{loadError}</p>
          <Button size="sm" onClick={() => void fetchProtocols()}>Tentar de novo</Button>
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<HeartPulse size={20} />}
          title={protocols.length ? 'Nenhum protocolo com essa busca' : 'Nenhum protocolo ainda'}
          text={protocols.length ? 'Limpe a busca ou troque o aluno.' : 'Registre o teste de Conconi e a prescrição semanal de cardio de um aluno.'}
          action={protocols.length ? undefined : <Button icon={<Plus size={16} />} onClick={() => setModalOpen(true)}>Novo protocolo</Button>}
        />
      ) : (
        <ul className="sc-grid pr-grid">
          {filtered.map((p) => {
            const c = p.conconi_test_result || {};
            const list: DayPrescription[] = p.days_prescription || [];
            return (
              <li key={p.id} className="sc-card">
                <div className="pr-card__head">
                  <div className="pr-card__who">
                    <p className="sc-card__title">{p.title}</p>
                    <p className="sc-card__meta">{p.student_name || 'Aluno'} · desde <time className="dc-num">{formatDate(p.protocol_date)}</time></p>
                  </div>
                  <Pill tone={p.status === 'ativo' || !p.status ? 'success' : 'neutral'} dot>{p.status === 'ativo' || !p.status ? 'Ativo' : p.status}</Pill>
                </div>
                <dl className="sc-kv pr-kv">
                  <div><dt>FC limiar</dt><dd className="dc-num">{fmt(c.deflectionHeartRate, ' bpm')}</dd></div>
                  <div><dt>Velocidade</dt><dd className="dc-num">{fmt(c.deflectionSpeedKmh, ' km/h')}</dd></div>
                  <div><dt>FC máx</dt><dd className="dc-num">{fmt(c.maxHeartRate, ' bpm')}</dd></div>
                  <div><dt>VO₂ máx</dt><dd className="dc-num">{fmt(c.vo2MaxEstimate)}</dd></div>
                </dl>
                {p.warmup_text ? <p className="pr-line"><span>Aquecimento</span>{p.warmup_text}</p> : null}
                {list.length ? (
                  <ul className="pr-days">
                    {list.map((d, i) => (
                      <li key={d.id || i}><b>{d.dayOfWeek}</b><span>{d.description}</span></li>
                    ))}
                  </ul>
                ) : null}
                {p.general_notes ? <p className="as-card__note">{p.general_notes}</p> : null}
                <div className="sc-card__foot">
                  <span className="sc-card__meta">Visível no app do aluno</span>
                  <Button size="sm" variant="ghost" iconOnly icon={<Trash2 size={14} />} aria-label={`Excluir ${p.title}`} title="Excluir" onClick={() => { setDeleteError(null); setToDelete(p); }} />
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Novo protocolo aeróbio"
        className="sc-modal--md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>Cancelar</Button>
            <Button variant="primary" type="submit" form="pr-form" disabled={saving || !studentId}>
              {saving ? 'Salvando…' : 'Salvar protocolo'}
            </Button>
          </>
        }
      >
        <form id="pr-form" className="sc-form" onSubmit={handleCreate}>
          {formError ? <p className="dc-form-error" role="alert">{formError}</p> : null}
          <div className="sc-form-grid">
            <div className="dc-field">
              <label htmlFor="pr-student">Aluno</label>
              <select id="pr-student" required className="dc-input" value={studentId} onChange={(e) => setStudentId(e.target.value)}>
                <option value="">Selecione…</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>{s.full_name}</option>
                ))}
              </select>
            </div>
            <div className="dc-field">
              <label htmlFor="pr-date">Início</label>
              <input id="pr-date" required type="date" className="dc-input" value={protocolDate} onChange={(e) => setProtocolDate(e.target.value)} />
            </div>
          </div>
          <div className="dc-field">
            <label htmlFor="pr-title">Nome do protocolo</label>
            <input id="pr-title" required className="dc-input" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="dc-field">
            <label htmlFor="pr-warm">Aquecimento</label>
            <input id="pr-warm" className="dc-input" value={warmupText} onChange={(e) => setWarmupText(e.target.value)} />
          </div>

          <h3 className="sc-form__title">Teste de Conconi</h3>
          <div className="sc-form-grid sc-form-grid--4">
            <div className="dc-field"><label htmlFor="pr-hr">FC limiar (bpm)</label><input id="pr-hr" type="number" className="dc-input dc-num" value={deflectionHR} onChange={(e) => setDeflectionHR(Number(e.target.value))} /></div>
            <div className="dc-field"><label htmlFor="pr-sp">Velocidade (km/h)</label><input id="pr-sp" type="number" step="0.1" className="dc-input dc-num" value={deflectionSpeed} onChange={(e) => setDeflectionSpeed(Number(e.target.value))} /></div>
            <div className="dc-field"><label htmlFor="pr-max">FC máx (bpm)</label><input id="pr-max" type="number" className="dc-input dc-num" value={maxHR} onChange={(e) => setMaxHR(Number(e.target.value))} /></div>
            <div className="dc-field"><label htmlFor="pr-vo">VO₂ máx</label><input id="pr-vo" type="number" step="0.1" className="dc-input dc-num" value={vo2Max} onChange={(e) => setVo2Max(Number(e.target.value))} /></div>
          </div>

          <div className="pr-week__head">
            <h3 className="sc-form__title">Semana</h3>
            <div className="pr-week__add" aria-label="Adicionar dia">
              {WEEK_DAYS.map((d) => (
                <button key={d} type="button" className="dc-pill" onClick={() => addDay(d)}>
                  <Plus size={12} /> {d.slice(0, 3)}
                </button>
              ))}
            </div>
          </div>
          <ul className="pr-week">
            {days.map((dp, idx) => (
              <li key={dp.id}>
                <label htmlFor={`pr-day-${dp.id}`}>{dp.dayOfWeek}</label>
                <input
                  id={`pr-day-${dp.id}`}
                  className="dc-input"
                  value={dp.description}
                  onChange={(e) => setDays((cur) => cur.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x)))}
                />
                <Button size="sm" variant="ghost" iconOnly icon={<X size={14} />} aria-label={`Remover ${dp.dayOfWeek}`} onClick={() => setDays((cur) => cur.filter((_, i) => i !== idx))} />
              </li>
            ))}
          </ul>

          <div className="dc-field">
            <label htmlFor="pr-notes">Observação para o aluno</label>
            <textarea id="pr-notes" rows={3} className="dc-input" value={generalNotes} onChange={(e) => setGeneralNotes(e.target.value)} />
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={!!toDelete}
        title="Excluir protocolo?"
        busy={deleting}
        error={deleteError}
        onConfirm={() => void confirmDelete()}
        onClose={() => setToDelete(null)}
      >
        <strong>{toDelete?.title}</strong> de {toDelete?.student_name || 'aluno'} sai do app do aluno. Não dá para desfazer.
      </ConfirmModal>
    </div>
  );
};

export default ProtocolsPage;
