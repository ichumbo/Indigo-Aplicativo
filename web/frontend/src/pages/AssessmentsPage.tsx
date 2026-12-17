import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRightLeft, ChevronLeft, ChevronRight, FileCheck2, LayoutGrid, List, Pencil, Plus, Printer } from 'lucide-react';
import { apiClient } from '../api/client';
import { PhysicalAssessment, StudentProfile } from '../types';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Overlay';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { EmptyState } from '../components/ui/EmptyState';
import { FilterPill } from '../components/ui/Pill';
import { SearchInput } from '../components/ui/SearchInput';
import { SkeletonCard } from '../components/ui/Skeleton';
import { Avatar } from '../components/ui/Avatar';
import {
  BodyCompositionProtocolId,
  PROTOCOLS_LIST,
  calculateComposition,
  SkinfoldValues,
  BodyPerimeters,
  BioimpedanceValues,
} from '../utils/body-composition-protocols';
import { printAssessmentReport } from '../utils/assessment-report-pdf';

const STEPS = ['Identificação', 'Protocolo', 'Dobras', 'Perímetros', 'Postura', 'Testes', 'Resultados', 'Parecer'] as const;

const SKINFOLD_FIELDS = [
  { key: 'chest', label: 'Peitoral' },
  { key: 'midaxillary', label: 'Axilar média' },
  { key: 'triceps', label: 'Tríceps' },
  { key: 'subscapular', label: 'Subescapular' },
  { key: 'abdominal', label: 'Abdômen' },
  { key: 'suprailiac', label: 'Supra-ilíaca' },
  { key: 'thigh', label: 'Coxa' },
  { key: 'calf', label: 'Panturrilha' },
] as const;

const PERIMETER_FIELDS = [
  { key: 'chest', label: 'Tórax' },
  { key: 'waist', label: 'Cintura' },
  { key: 'abdomen', label: 'Abdômen' },
  { key: 'hip', label: 'Quadril' },
  { key: 'rightArmContracted', label: 'Braço D. contraído' },
  { key: 'leftArmContracted', label: 'Braço E. contraído' },
  { key: 'rightThigh', label: 'Coxa D.' },
  { key: 'leftThigh', label: 'Coxa E.' },
  { key: 'rightCalf', label: 'Panturrilha D.' },
] as const;

const TYPE_FILTERS = [
  { id: 'all', label: 'Todas' },
  { id: 'periodica', label: 'Periódicas' },
  { id: 'inicial', label: 'Iniciais' },
] as const;

const DEFAULT_SKINFOLDS: SkinfoldValues = { chest: 12, midaxillary: 14, triceps: 15, subscapular: 16, abdominal: 22, suprailiac: 18, thigh: 16, calf: 10 };
const DEFAULT_BIO: BioimpedanceValues = { bodyFatPercent: 16.5, visceralFat: 4, boneMassKg: 3.2, basalMetabolicRateKcal: 1750, metabolicAge: 25 };
const DEFAULT_PERIMETERS: BodyPerimeters = {
  neck: 38, chest: 98, waist: 82, abdomen: 86, hip: 100, rightArmRelaxed: 35, rightArmContracted: 38, leftArmRelaxed: 35,
  leftArmContracted: 37.5, rightForearm: 29, leftForearm: 29, rightThigh: 56, leftThigh: 56, rightCalf: 37, leftCalf: 37,
};

const isoToday = () => new Date().toISOString().split('T')[0];
const isoIn = (days: number) => new Date(Date.now() + days * 86400000).toISOString().split('T')[0];

function formatDate(dateStr?: string) {
  if (!dateStr) return '—';
  const date = new Date(/^\d{4}-\d{2}-\d{2}/.test(dateStr) ? `${dateStr.slice(0, 10)}T12:00:00` : dateStr);
  if (isNaN(date.getTime())) return dateStr;
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

const typeLabel = (t?: string) => (t?.toLowerCase() === 'inicial' ? 'Inicial' : 'Periódica');
const num = (v: unknown) => (typeof v === 'number' && !isNaN(v) ? v : typeof v === 'string' && v !== '' && !isNaN(Number(v)) ? Number(v) : undefined);
const fmt = (v: unknown, unit = '') => {
  const n = num(v);
  return n === undefined ? '—' : `${n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}${unit}`;
};

function NumberField({ label, value, step, onChange }: { label: string; value: number | undefined; step?: string; onChange: (n: number) => void }) {
  const id = `f-${label.replace(/\W+/g, '-').toLowerCase()}`;
  return (
    <div className="dc-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        step={step}
        className="dc-input dc-num"
        value={value ?? ''}
        onChange={(e) => onChange(parseFloat(e.target.value) || 0)}
      />
    </div>
  );
}

export const AssessmentsPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const studentParam = searchParams.get('studentId');
  const { user, trainerProfile } = useAuth();
  const [assessments, setAssessments] = useState<PhysicalAssessment[]>([]);
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [studentFilter, setStudentFilter] = useState<string>(studentParam || 'all');

  const [detail, setDetail] = useState<PhysicalAssessment | null>(null);
  const [toDelete, setToDelete] = useState<PhysicalAssessment | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [compareFirst, setCompareFirst] = useState('');
  const [compareSecond, setCompareSecond] = useState('');
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);

  // Formulário (nova ou edição)
  const [wizardOpen, setWizardOpen] = useState(() => searchParams.get('nova') === '1');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [wizardError, setWizardError] = useState<string | null>(null);

  const [wStudentId, setWStudentId] = useState(studentParam || '');
  const [wDate, setWDate] = useState(isoToday);
  const [wType, setWType] = useState('periodica');
  const [wWeightKg, setWWeightKg] = useState(75);
  const [wHeightCm, setWHeightCm] = useState(175);
  const [wAge, setWAge] = useState(28);
  const [wGender, setWGender] = useState<'male' | 'female'>('male');
  const [wProtocol, setWProtocol] = useState<BodyCompositionProtocolId>('jackson-pollock-7');
  const [wSkinfolds, setWSkinfolds] = useState<SkinfoldValues>(DEFAULT_SKINFOLDS);
  const [wBio, setWBio] = useState<BioimpedanceValues>(DEFAULT_BIO);
  const [wPerimeters, setWPerimeters] = useState<BodyPerimeters>(DEFAULT_PERIMETERS);
  const [wPosturalNotes, setWPosturalNotes] = useState('');
  const [wPhotoConsent, setWPhotoConsent] = useState(true);
  const [wWells, setWWells] = useState(32);
  const [wPushUps, setWPushUps] = useState(28);
  const [wSitUps, setWSitUps] = useState(35);
  const [wVo2, setWVo2] = useState(42.5);
  const [wConclusion, setWConclusion] = useState('');
  const [wNextDate, setWNextDate] = useState(() => isoIn(60));

  const fetchAssessments = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [assRes, stRes] = await Promise.all([apiClient.get('/assessments'), apiClient.get('/students')]);
      const listStudents: StudentProfile[] = stRes.data.students || [];
      setAssessments(assRes.data.assessments || []);
      setStudents(listStudents);
      setWStudentId((cur) => cur || listStudents[0]?.id || '');
    } catch {
      setLoadError('Não foi possível carregar as avaliações. Verifique a conexão e tente de novo.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAssessments();
  }, [fetchAssessments]);

  const handleStudentSelect = (id: string) => {
    setWStudentId(id);
    const s = students.find((x) => x.id === id);
    if (s) setWGender(s.gender === 'female' ? 'female' : 'male');
  };

  const calculated = useMemo(
    () => calculateComposition(wProtocol, wGender, wAge, wWeightKg, wHeightCm, wSkinfolds, wBio),
    [wProtocol, wGender, wAge, wWeightKg, wHeightCm, wSkinfolds, wBio],
  );

  const openNew = () => {
    setEditingId(null);
    setStep(1);
    setWizardError(null);
    setWDate(isoToday());
    setWType('periodica');
    setWConclusion('');
    setWPosturalNotes('');
    setWNextDate(isoIn(60));
    setWizardOpen(true);
  };

  const openEdit = (a: PhysicalAssessment) => {
    const comp = (a.body_composition || {}) as Record<string, any>;
    const gi = (a.general_info || {}) as Record<string, any>;
    setEditingId(a.id);
    setWStudentId(a.student_id);
    setWDate((a.assessment_date || isoToday()).slice(0, 10));
    setWType(a.type?.toLowerCase() === 'inicial' ? 'inicial' : 'periodica');
    setWWeightKg(num(comp.weightKg ?? gi.weightKg) ?? 75);
    setWHeightCm(num(comp.heightCm ?? gi.heightCm) ?? 175);
    setWAge(num(gi.age) ?? 28);
    setWGender(gi.gender === 'female' || a.student?.gender === 'female' ? 'female' : 'male');
    const proto = PROTOCOLS_LIST.find((p) => p.id === comp.protocolId);
    setWProtocol(proto ? proto.id : comp.method === 'bioimpedance' ? 'bioimpedance' : 'jackson-pollock-7');
    setWSkinfolds({ ...DEFAULT_SKINFOLDS, ...(a.skinfolds || {}) });
    setWBio(comp.method === 'bioimpedance' && num(comp.bodyFatPercent) !== undefined ? { ...DEFAULT_BIO, bodyFatPercent: Number(comp.bodyFatPercent) } : DEFAULT_BIO);
    setWPerimeters({ ...DEFAULT_PERIMETERS, ...(a.perimeters || {}) });
    setWPosturalNotes(a.postural?.notes || '');
    setWPhotoConsent(a.postural?.photoConsent ?? true);
    setWWells(num(a.functional?.wellsBenchCm) ?? 0);
    setWPushUps(num(a.functional?.pushUpsReps) ?? 0);
    setWSitUps(num(a.functional?.sitUpsReps) ?? 0);
    setWVo2(num(a.cardio?.vo2Max) ?? 0);
    setWConclusion(a.conclusion || '');
    setWNextDate(gi.nextReassessmentDate || isoIn(60));
    setStep(1);
    setWizardError(null);
    setDetail(null);
    setWizardOpen(true);
  };

  const handleSave = async () => {
    setSaving(true);
    setWizardError(null);
    const payload = {
      assessmentDate: wDate,
      type: wType,
      generalInfo: { age: wAge, gender: wGender, heightCm: wHeightCm, weightKg: wWeightKg, nextReassessmentDate: wNextDate },
      bodyComposition: {
        protocolId: wProtocol,
        weightKg: wWeightKg,
        heightCm: wHeightCm,
        bodyFatPercent: calculated.bodyFatPercent,
        fatMassKg: calculated.fatMassKg,
        leanMassKg: calculated.leanMassKg,
        bmi: calculated.bmi,
        idealWeightKg: calculated.idealWeightKg,
        classification: calculated.classification,
        bodyDensity: calculated.bodyDensity,
        method: wProtocol === 'bioimpedance' ? 'bioimpedance' : 'dobras',
      },
      skinfolds: wProtocol !== 'bioimpedance' ? wSkinfolds : undefined,
      perimeters: wPerimeters,
      functional: { wellsBenchCm: wWells, pushUpsReps: wPushUps, sitUpsReps: wSitUps },
      cardio: { vo2Max: wVo2 },
      postural: { notes: wPosturalNotes, photoConsent: wPhotoConsent },
      conclusion: wConclusion,
    };
    try {
      if (editingId) await apiClient.put(`/assessments/${editingId}`, payload);
      else await apiClient.post('/assessments', { ...payload, studentId: wStudentId });
      setWizardOpen(false);
      setEditingId(null);
      setStep(1);
      void fetchAssessments();
    } catch (err: any) {
      setWizardError(err.response?.data?.message || 'Não foi possível salvar a avaliação. Revise os campos e tente de novo.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await apiClient.delete(`/assessments/${toDelete.id}`);
      setAssessments((cur) => cur.filter((x) => x.id !== toDelete.id));
      setDetail(null);
      setToDelete(null);
    } catch {
      setDeleteError('Não foi possível excluir a avaliação. Tente de novo.');
    } finally {
      setDeleting(false);
    }
  };

  const handleGoCompare = () => {
    if (!compareFirst || !compareSecond) {
      setCompareError('Selecione as duas avaliações.');
      return;
    }
    if (compareFirst === compareSecond) {
      setCompareError('Escolha duas avaliações diferentes.');
      return;
    }
    navigate(`/avaliacoes/comparativo?first=${compareFirst}&second=${compareSecond}`);
  };

  const handlePrint = (a: PhysicalAssessment) => {
    const comp = (a.body_composition || {}) as Record<string, any>;
    printAssessmentReport({
      trainerName: user?.name || 'Personal DragonCorp',
      trainerCref: trainerProfile?.cref_number ? `${trainerProfile.cref_number}/${trainerProfile.cref_state || 'SP'}` : undefined,
      businessName: 'DragonCorp',
      primaryColor: localStorage.getItem('dragoncorp_brand_primary') || '#D90000',
      studentName: a.student?.full_name || 'Aluno',
      studentGender: (a.student?.gender as any) || 'male',
      studentAge: num(a.general_info?.age) ?? 28,
      assessmentDate: a.assessment_date,
      type: a.type,
      protocolName: comp.protocolId || 'Pollock 7 Dobras',
      weightKg: comp.weightKg || 75,
      heightCm: comp.heightCm || 175,
      bmi: comp.bmi || 24.5,
      bmiClassification: 'Normal',
      bodyFatPercent: comp.bodyFatPercent || 16,
      fatMassKg: comp.fatMassKg || 12,
      leanMassKg: comp.leanMassKg || 63,
      idealWeightKg: comp.idealWeightKg || 72,
      classification: comp.classification || 'Bom / Adequado',
      skinfolds: a.skinfolds as any,
      perimeters: a.perimeters as any,
      conclusion: a.conclusion || '',
    });
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assessments.filter((a) => {
      const hay = `${a.student?.full_name || ''} ${a.conclusion || ''}`.toLowerCase();
      return (
        (!q || hay.includes(q)) &&
        (typeFilter === 'all' || a.type?.toLowerCase() === typeFilter) &&
        (studentFilter === 'all' || a.student_id === studentFilter)
      );
    });
  }, [assessments, search, typeFilter, studentFilter]);

  const stats = useMemo(() => {
    let w = 0, wn = 0, f = 0, fn = 0, due = 0;
    const today = isoToday();
    const limit = isoIn(30);
    for (const a of assessments) {
      const c = a.body_composition || {};
      if (num(c.weightKg) !== undefined) { w += Number(c.weightKg); wn++; }
      if (num(c.bodyFatPercent) !== undefined) { f += Number(c.bodyFatPercent); fn++; }
      const next = a.general_info?.nextReassessmentDate;
      if (typeof next === 'string' && next <= limit && next >= today) due++;
    }
    return { avgW: wn ? w / wn : undefined, avgF: fn ? f / fn : undefined, due };
  }, [assessments]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: assessments.length, periodica: 0, inicial: 0 };
    for (const a of assessments) {
      const t = a.type?.toLowerCase();
      if (t && t in c) c[t]++;
    }
    return c;
  }, [assessments]);

  const isBio = wProtocol === 'bioimpedance';
  const protocolName = PROTOCOLS_LIST.find((p) => p.id === wProtocol)?.name;

  return (
    <div className="sc-page">
      <div className="dc-page-head">
        <div>
          <h1 className="dc-page-title">Avaliações</h1>
          <p className="dc-page-sub">Composição corporal, dobras, perímetros e laudos dos seus alunos.</p>
        </div>
        <div className="sc-actions dc-page-head__actions">
          <Button icon={<ArrowRightLeft size={16} />} data-tour="assessments.compare" onClick={() => { setCompareError(null); setCompareOpen(true); }} disabled={assessments.length < 2}>
            Comparar
          </Button>
          <Button variant="primary" icon={<Plus size={16} />} data-tour="assessments.new" onClick={openNew}>
            Nova avaliação
          </Button>
        </div>
      </div>

      <dl className="sc-metrics">
        <div>
          <dt>Avaliações</dt>
          <dd className="dc-num">{assessments.length}</dd>
        </div>
        <div>
          <dt>Peso médio</dt>
          <dd className="dc-num">{fmt(stats.avgW)}<small> kg</small></dd>
        </div>
        <div>
          <dt>Gordura média</dt>
          <dd className="dc-num">{fmt(stats.avgF)}<small> %</small></dd>
        </div>
        <div>
          <dt>Reavaliações em 30 dias</dt>
          <dd className="dc-num">{stats.due}</dd>
        </div>
      </dl>

      <div className="dc-toolbar sc-toolbar">
        <SearchInput className="dc-toolbar__search" label="Buscar avaliações" placeholder="Buscar por aluno ou parecer" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className="dc-input sc-select" aria-label="Filtrar por aluno" value={studentFilter} onChange={(e) => setStudentFilter(e.target.value)}>
          <option value="all">Todos os alunos</option>
          {students.map((s) => (
            <option key={s.id} value={s.id}>{s.full_name}</option>
          ))}
        </select>
        <div className="dc-filters">
          {TYPE_FILTERS.map((t) => (
            <FilterPill key={t.id} active={typeFilter === t.id} count={counts[t.id]} onClick={() => setTypeFilter(t.id)}>
              {t.label}
            </FilterPill>
          ))}
        </div>
        <div className="dc-seg sc-toolbar__end" role="group" aria-label="Visualização">
          <button type="button" aria-pressed={viewMode === 'grid'} onClick={() => setViewMode('grid')} aria-label="Cartões">
            <LayoutGrid size={14} />
          </button>
          <button type="button" aria-pressed={viewMode === 'table'} onClick={() => setViewMode('table')} aria-label="Tabela">
            <List size={14} />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="sc-grid">
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
        </div>
      ) : loadError ? (
        <div className="sc-error" role="alert">
          <p>{loadError}</p>
          <Button size="sm" onClick={() => void fetchAssessments()}>Tentar de novo</Button>
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<FileCheck2 size={20} />}
          title={assessments.length ? 'Nenhuma avaliação com esses filtros' : 'Nenhuma avaliação ainda'}
          text={assessments.length ? 'Limpe a busca ou troque o filtro.' : 'Registre a primeira avaliação para acompanhar dobras, perímetros e composição corporal.'}
          action={assessments.length ? undefined : <Button icon={<Plus size={16} />} onClick={openNew}>Nova avaliação</Button>}
        />
      ) : viewMode === 'grid' ? (
        <ul className="sc-grid">
          {filtered.map((a) => {
            const c = a.body_composition || {};
            return (
              <li key={a.id} className="sc-card as-card">
                <div className="as-card__head">
                  <Avatar name={a.student?.full_name || 'Aluno'} src={a.student?.avatar_url} />
                  <div className="as-card__who">
                    <p className="sc-card__title">{a.student?.full_name || 'Aluno'}</p>
                    <p className="sc-card__meta">
                      <time className="dc-num">{formatDate(a.assessment_date)}</time> · {typeLabel(a.type)}
                    </p>
                  </div>
                </div>
                <dl className="sc-kv sc-kv--3">
                  <div><dt>Peso</dt><dd className="dc-num">{fmt(c.weightKg, ' kg')}</dd></div>
                  <div><dt>Gordura</dt><dd className="dc-num">{fmt(c.bodyFatPercent, '%')}</dd></div>
                  <div><dt>Massa magra</dt><dd className="dc-num">{fmt(c.leanMassKg, ' kg')}</dd></div>
                </dl>
                {a.conclusion ? <p className="as-card__note">{a.conclusion}</p> : null}
                <div className="sc-card__foot">
                  <Button size="sm" onClick={() => setDetail(a)}>Ver laudo</Button>
                  <Button size="sm" variant="ghost" icon={<Pencil size={14} />} onClick={() => openEdit(a)}>Editar</Button>
                  <Button size="sm" variant="ghost" iconOnly icon={<Printer size={14} />} aria-label="Imprimir laudo" title="Imprimir laudo" onClick={() => handlePrint(a)} />
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="sc-table dc-table-wrap">
          <table className="dc-table">
            <thead>
              <tr>
                <th>Aluno</th>
                <th>Data</th>
                <th>Tipo</th>
                <th className="sc-r">Peso</th>
                <th className="sc-r">Gordura</th>
                <th className="sc-r">Massa magra</th>
                <th className="sc-r">IMC</th>
                <th aria-label="Ações" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((a) => {
                const c = a.body_composition || {};
                return (
                  <tr key={a.id}>
                    <td className="sc-strong">{a.student?.full_name || 'Aluno'}</td>
                    <td className="dc-num">{formatDate(a.assessment_date)}</td>
                    <td>{typeLabel(a.type)}</td>
                    <td className="sc-r dc-num">{fmt(c.weightKg, ' kg')}</td>
                    <td className="sc-r dc-num">{fmt(c.bodyFatPercent, '%')}</td>
                    <td className="sc-r dc-num">{fmt(c.leanMassKg, ' kg')}</td>
                    <td className="sc-r dc-num">{fmt(c.bmi)}</td>
                    <td>
                      <div className="dc-row-actions">
                        <Button size="sm" variant="ghost" onClick={() => setDetail(a)}>Ver</Button>
                        <Button size="sm" variant="ghost" iconOnly icon={<Pencil size={14} />} aria-label="Editar" onClick={() => openEdit(a)} />
                        <Button size="sm" variant="ghost" iconOnly icon={<Printer size={14} />} aria-label="Imprimir laudo" onClick={() => handlePrint(a)} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Formulário: nova avaliação ou edição */}
      <Modal
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        title={editingId ? 'Editar avaliação' : 'Nova avaliação'}
        className="sc-modal--lg"
        footer={
          <div className="sc-foot-split">
            {step > 1 ? (
              <Button variant="ghost" icon={<ChevronLeft size={16} />} onClick={() => setStep(step - 1)}>Voltar</Button>
            ) : (
              <Button variant="ghost" onClick={() => setWizardOpen(false)}>Cancelar</Button>
            )}
            <div className="sc-actions">
              {editingId && step < 8 ? (
                <Button onClick={handleSave} disabled={saving}>{saving ? 'Salvando…' : 'Salvar alterações'}</Button>
              ) : null}
              {step < 8 ? (
                <Button variant="primary" onClick={() => setStep(step + 1)}>
                  Próxima <ChevronRight size={16} />
                </Button>
              ) : (
                <Button variant="primary" onClick={handleSave} disabled={saving || (!editingId && !wStudentId)}>
                  {saving ? 'Salvando…' : editingId ? 'Salvar alterações' : 'Salvar avaliação'}
                </Button>
              )}
            </div>
          </div>
        }
      >
        <ol className="sc-steps" aria-label="Etapas">
          {STEPS.map((label, i) => {
            const n = i + 1;
            return (
              <li key={label}>
                <button type="button" aria-current={step === n ? 'step' : undefined} data-done={step > n} onClick={() => setStep(n)}>
                  <span className="dc-num">{n}</span>
                  {label}
                </button>
              </li>
            );
          })}
        </ol>

        {wizardError ? <p className="dc-form-error" role="alert">{wizardError}</p> : null}

        {step === 1 && (
          <div className="sc-form">
            <div className="sc-form-grid">
              <div className="dc-field">
                <label htmlFor="as-student">Aluno</label>
                <select id="as-student" className="dc-input" value={wStudentId} onChange={(e) => handleStudentSelect(e.target.value)} disabled={!!editingId}>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>{s.full_name}</option>
                  ))}
                </select>
              </div>
              <div className="dc-field">
                <label htmlFor="as-date">Data</label>
                <input id="as-date" type="date" className="dc-input" value={wDate} onChange={(e) => setWDate(e.target.value)} />
              </div>
              <div className="dc-field">
                <label htmlFor="as-type">Tipo</label>
                <select id="as-type" className="dc-input" value={wType} onChange={(e) => setWType(e.target.value)}>
                  <option value="periodica">Periódica</option>
                  <option value="inicial">Inicial</option>
                </select>
              </div>
            </div>
            <h3 className="sc-form__title">Dados básicos</h3>
            <div className="sc-form-grid sc-form-grid--4">
              <NumberField label="Peso (kg)" step="0.1" value={wWeightKg} onChange={setWWeightKg} />
              <NumberField label="Altura (cm)" value={wHeightCm} onChange={setWHeightCm} />
              <NumberField label="Idade" value={wAge} onChange={(n) => setWAge(Math.round(n) || 18)} />
              <div className="dc-field">
                <label htmlFor="as-sex">Sexo biológico</label>
                <select id="as-sex" className="dc-input" value={wGender} onChange={(e) => setWGender(e.target.value as 'male' | 'female')}>
                  <option value="male">Masculino</option>
                  <option value="female">Feminino</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="sc-choices" role="radiogroup" aria-label="Protocolo">
            {PROTOCOLS_LIST.map((p) => (
              <button key={p.id} type="button" role="radio" aria-checked={wProtocol === p.id} className="sc-choice" onClick={() => setWProtocol(p.id)}>
                <span className="sc-choice__name">{p.name}</span>
                <span className="sc-choice__text">{p.description}</span>
              </button>
            ))}
          </div>
        )}

        {step === 3 && (
          <div className="sc-form">
            <p className="sc-form__hint">{isBio ? 'Valores da balança de bioimpedância.' : `${protocolName}: espessuras em milímetros.`}</p>
            {isBio ? (
              <div className="sc-form-grid">
                <NumberField label="Gordura (%)" step="0.1" value={wBio.bodyFatPercent} onChange={(n) => setWBio({ ...wBio, bodyFatPercent: n })} />
                <NumberField label="Gordura visceral (nível)" value={wBio.visceralFat} onChange={(n) => setWBio({ ...wBio, visceralFat: Math.round(n) })} />
              </div>
            ) : (
              <div className="sc-form-grid sc-form-grid--4">
                {SKINFOLD_FIELDS.map((f) => (
                  <NumberField key={f.key} label={`${f.label} (mm)`} step="0.5" value={wSkinfolds[f.key]} onChange={(n) => setWSkinfolds({ ...wSkinfolds, [f.key]: n })} />
                ))}
              </div>
            )}
          </div>
        )}

        {step === 4 && (
          <div className="sc-form">
            <p className="sc-form__hint">Medidas em centímetros, com fita inelástica.</p>
            <div className="sc-form-grid sc-form-grid--3">
              {PERIMETER_FIELDS.map((f) => (
                <NumberField key={f.key} label={f.label} step="0.5" value={wPerimeters[f.key]} onChange={(n) => setWPerimeters({ ...wPerimeters, [f.key]: n })} />
              ))}
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="sc-form">
            <div className="dc-field">
              <label htmlFor="as-postural">Observações posturais</label>
              <textarea id="as-postural" rows={4} className="dc-input" placeholder="Ex.: anteriorização de ombros, leve escoliose lombar" value={wPosturalNotes} onChange={(e) => setWPosturalNotes(e.target.value)} />
            </div>
            <label className="sc-check">
              <input type="checkbox" checked={wPhotoConsent} onChange={(e) => setWPhotoConsent(e.target.checked)} />
              Aluno autorizou o registro de fotos
            </label>
          </div>
        )}

        {step === 6 && (
          <div className="sc-form-grid">
            <NumberField label="Banco de Wells (cm)" value={wWells} onChange={setWWells} />
            <NumberField label="Flexões de braço (reps)" value={wPushUps} onChange={(n) => setWPushUps(Math.round(n))} />
            <NumberField label="Abdominais em 1 min (reps)" value={wSitUps} onChange={(n) => setWSitUps(Math.round(n))} />
            <NumberField label="VO₂ máx (mL/kg/min)" step="0.1" value={wVo2} onChange={setWVo2} />
          </div>
        )}

        {step === 7 && (
          <div className="sc-form">
            <p className="sc-form__hint">Calculado com {protocolName}. Atualiza ao mudar as medidas.</p>
            <dl className="sc-metrics sc-metrics--inline">
              <div><dt>Gordura</dt><dd className="dc-num">{fmt(calculated.bodyFatPercent)}<small> %</small></dd></div>
              <div><dt>Massa magra</dt><dd className="dc-num">{fmt(calculated.leanMassKg)}<small> kg</small></dd></div>
              <div><dt>Massa gorda</dt><dd className="dc-num">{fmt(calculated.fatMassKg)}<small> kg</small></dd></div>
              <div><dt>IMC</dt><dd className="dc-num">{fmt(calculated.bmi)}</dd></div>
            </dl>
            <p className="sc-form__line">Classificação: <strong>{calculated.classification}</strong> · Peso de referência: <span className="dc-num">{fmt(calculated.idealWeightKg, ' kg')}</span></p>
          </div>
        )}

        {step === 8 && (
          <div className="sc-form">
            <div className="dc-field">
              <label htmlFor="as-conclusion">Parecer</label>
              <textarea id="as-conclusion" rows={5} className="dc-input" placeholder="Pontos de evolução e foco das próximas semanas" value={wConclusion} onChange={(e) => setWConclusion(e.target.value)} />
            </div>
            <div className="dc-field sc-field--narrow">
              <label htmlFor="as-next">Próxima reavaliação</label>
              <input id="as-next" type="date" className="dc-input" value={wNextDate} onChange={(e) => setWNextDate(e.target.value)} />
            </div>
          </div>
        )}
      </Modal>

      {/* Laudo */}
      <Modal
        open={!!detail}
        onClose={() => setDetail(null)}
        title={detail ? detail.student?.full_name || 'Avaliação' : ''}
        className="sc-modal--md"
        footer={
          detail ? (
            <div className="sc-foot-split">
              <Button variant="ghost" className="sc-danger-link" onClick={() => { setDeleteError(null); setToDelete(detail); setDetail(null); }}>Excluir</Button>
              <div className="sc-actions">
                <Button icon={<Printer size={15} />} onClick={() => handlePrint(detail)}>Imprimir</Button>
                <Button variant="primary" icon={<Pencil size={15} />} onClick={() => openEdit(detail)}>Editar</Button>
              </div>
            </div>
          ) : null
        }
      >
        {detail ? (
          <div className="sc-form">
            <p className="sc-card__meta">
              <time className="dc-num">{formatDate(detail.assessment_date)}</time> · {typeLabel(detail.type)}
              {detail.body_composition?.method ? ` · ${detail.body_composition.method === 'bioimpedance' ? 'Bioimpedância' : 'Dobras cutâneas'}` : ''}
            </p>
            <dl className="sc-metrics sc-metrics--inline">
              <div><dt>Peso</dt><dd className="dc-num">{fmt(detail.body_composition?.weightKg)}<small> kg</small></dd></div>
              <div><dt>Gordura</dt><dd className="dc-num">{fmt(detail.body_composition?.bodyFatPercent)}<small> %</small></dd></div>
              <div><dt>Massa magra</dt><dd className="dc-num">{fmt(detail.body_composition?.leanMassKg)}<small> kg</small></dd></div>
              <div><dt>IMC</dt><dd className="dc-num">{fmt(detail.body_composition?.bmi)}</dd></div>
            </dl>
            {detail.perimeters && Object.keys(detail.perimeters).length ? (
              <>
                <h3 className="sc-form__title">Perímetros</h3>
                <dl className="sc-kvlist">
                  {PERIMETER_FIELDS.filter((f) => detail.perimeters?.[f.key] !== undefined).map((f) => (
                    <div key={f.key}><dt>{f.label}</dt><dd className="dc-num">{fmt(detail.perimeters?.[f.key], ' cm')}</dd></div>
                  ))}
                </dl>
              </>
            ) : null}
            {detail.conclusion ? (
              <>
                <h3 className="sc-form__title">Parecer</h3>
                <p className="sc-prose">{detail.conclusion}</p>
              </>
            ) : null}
          </div>
        ) : null}
      </Modal>

      <ConfirmModal
        open={!!toDelete}
        title="Excluir avaliação?"
        busy={deleting}
        error={deleteError}
        onConfirm={() => void confirmDelete()}
        onClose={() => setToDelete(null)}
      >
        A avaliação de <strong>{toDelete?.student?.full_name || 'aluno'}</strong> em <span className="dc-num">{formatDate(toDelete?.assessment_date)}</span> será removida. Não dá para desfazer.
      </ConfirmModal>

      {/* Comparar */}
      <Modal
        open={compareOpen}
        onClose={() => setCompareOpen(false)}
        title="Comparar avaliações"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCompareOpen(false)}>Cancelar</Button>
            <Button variant="primary" onClick={handleGoCompare}>Comparar</Button>
          </>
        }
      >
        {(['first', 'second'] as const).map((k) => (
          <div key={k} className="dc-field">
            <label htmlFor={`cmp-${k}`}>{k === 'first' ? 'Avaliação anterior' : 'Avaliação atual'}</label>
            <select
              id={`cmp-${k}`}
              className="dc-input"
              value={k === 'first' ? compareFirst : compareSecond}
              onChange={(e) => { setCompareError(null); (k === 'first' ? setCompareFirst : setCompareSecond)(e.target.value); }}
            >
              <option value="">Selecione…</option>
              {assessments.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.student?.full_name} · {formatDate(a.assessment_date)} · {fmt(a.body_composition?.bodyFatPercent, '%')}
                </option>
              ))}
            </select>
          </div>
        ))}
        {compareError ? <p className="dc-form-error" role="alert">{compareError}</p> : null}
      </Modal>
    </div>
  );
};

export default AssessmentsPage;
