import { useDeferredValue, useMemo, useState } from 'react';
import { Send } from 'lucide-react';
import { apiClient } from '../api/client';
import { Drawer } from '../components/ui/Overlay';
import { Button } from '../components/ui/Button';
import { SearchInput } from '../components/ui/SearchInput';
import { Avatar } from '../components/ui/Avatar';
import { useToast } from '../components/ui/Toast';
import type { StudentRow } from '../workspace/derive';
import { addDaysIso, type RawPlan, type WorkoutTemplate } from './model';

export type ApplySource = { kind: 'template' | 'workout'; id: string };

interface Props {
  onClose: () => void;
  onApplied: (count: number) => void;
  templates: WorkoutTemplate[];
  workouts: RawPlan[];
  students: StudentRow[];
  initialSource: ApplySource | null;
  initialStudents: string[];
}

const encode = (s: ApplySource | null) => (s ? `${s.kind}:${s.id}` : '');
const decode = (v: string): ApplySource | null => {
  const [kind, ...rest] = v.split(':');
  return kind === 'template' || kind === 'workout' ? { kind, id: rest.join(':') } : null;
};

/** Montado só quando aberto: estado inicial vem das props. */
export function ApplyDrawer({ onClose, onApplied, templates, workouts, students, initialSource, initialStudents }: Props) {
  const toast = useToast();
  const [source, setSource] = useState(encode(initialSource ?? (templates[0] ? { kind: 'template', id: templates[0].id } : null)));
  const [picked, setPicked] = useState<Set<string>>(() => new Set(initialStudents));
  const [initialSet] = useState(() => new Set(initialStudents));
  const [mode, setMode] = useState<'draft' | 'release'>('draft');
  const parsed = decode(source);
  const tpl = parsed?.kind === 'template' ? templates.find((t) => t.id === parsed.id) : undefined;
  const [validUntil, setValidUntil] = useState(() => addDaysIso(tpl?.duration_days ?? 60));
  const [query, setQuery] = useState('');
  const deferred = useDeferredValue(query);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const visible = useMemo(() => {
    const q = deferred.trim().toLowerCase();
    const list = q ? students.filter((s) => s.searchText.includes(q)) : students;
    // pré-selecionados (vindos da tela de Alunos) primeiro
    return list.toSorted((a, b) => Number(initialSet.has(b.id)) - Number(initialSet.has(a.id)));
  }, [students, deferred, initialSet]);

  const toggle = (id: string) =>
    setPicked((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const allVisibleOn = visible.length > 0 && visible.every((s) => picked.has(s.id));

  const submit = async () => {
    if (!parsed) return setError('Escolha um modelo ou treino de origem.');
    if (picked.size === 0) return setError('Selecione pelo menos um aluno.');
    setBusy(true);
    setError(null);
    try {
      const url = parsed.kind === 'template' ? `/workout-templates/${parsed.id}/apply` : `/workouts/${parsed.id}/apply`;
      const res = await apiClient.post(url, { studentIds: [...picked], mode, validUntil });
      const n = res.data?.workouts?.length ?? picked.size;
      toast.show(mode === 'release' ? `Treino liberado para ${n} ${n === 1 ? 'aluno' : 'alunos'}.` : `${n} ${n === 1 ? 'rascunho criado' : 'rascunhos criados'}.`);
      onApplied(n);
    } catch (err) {
      setError((err as { response?: { data?: { message?: string } } }).response?.data?.message ?? 'Não foi possível aplicar.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer
      open
      onClose={onClose}
      title="Aplicar a alunos"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" icon={<Send size={15} />} disabled={busy || picked.size === 0 || !parsed} onClick={() => void submit()}>
            {busy ? 'Aplicando…' : `Aplicar a ${picked.size} ${picked.size === 1 ? 'aluno' : 'alunos'}`}
          </Button>
        </>
      }
    >
      <div className="wk-apply__section">
        <label className="wk-apply__label" htmlFor="wk-src">
          Origem
        </label>
        <select
          id="wk-src"
          className="dc-input"
          style={{ width: '100%' }}
          value={source}
          onChange={(e) => {
            setSource(e.target.value);
            const d = decode(e.target.value);
            const t = d?.kind === 'template' ? templates.find((x) => x.id === d.id) : undefined;
            if (t) setValidUntil(addDaysIso(t.duration_days ?? 60));
          }}
        >
          <option value="">Escolha…</option>
          {templates.length ? (
            <optgroup label="Modelos">
              {templates.map((t) => (
                <option key={t.id} value={`template:${t.id}`}>
                  {t.name} · {t.sessions?.length ?? 0} {(t.sessions?.length ?? 0) === 1 ? 'dia' : 'dias'}
                </option>
              ))}
            </optgroup>
          ) : null}
          {workouts.length ? (
            <optgroup label="Copiar treino de um aluno">
              {workouts.map((w) => (
                <option key={w.id} value={`workout:${w.id}`}>
                  {w.name} — {w.student?.full_name ?? 'aluno'}
                </option>
              ))}
            </optgroup>
          ) : null}
        </select>
      </div>

      <div className="wk-apply__section">
        <span className="wk-apply__label">Como entregar</span>
        <div className="wk-mode" role="radiogroup" aria-label="Como entregar">
          <label>
            <input type="radio" name="wk-mode" checked={mode === 'draft'} onChange={() => setMode('draft')} />
            Rascunho
            <small>Revise antes de liberar</small>
          </label>
          <label>
            <input type="radio" name="wk-mode" checked={mode === 'release'} onChange={() => setMode('release')} />
            Liberar agora
            <small>Aluno recebe aviso no app</small>
          </label>
        </div>
      </div>

      <div className="wk-apply__section">
        <label className="wk-apply__label" htmlFor="wk-valid">
          Válido até
        </label>
        <input id="wk-valid" type="date" className="dc-input" style={{ width: '100%' }} value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
      </div>

      <div className="wk-apply__section">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span className="wk-apply__label" style={{ margin: 0 }}>
            Alunos · {picked.size} selecionado{picked.size === 1 ? '' : 's'}
          </span>
          <button
            type="button"
            className="dc-card__action"
            onClick={() =>
              setPicked((cur) => {
                const next = new Set(cur);
                for (const s of visible) {
                  if (allVisibleOn) next.delete(s.id);
                  else next.add(s.id);
                }
                return next;
              })
            }
          >
            {allVisibleOn ? 'Limpar' : 'Selecionar todos'}
          </button>
        </div>
        <SearchInput label="Buscar aluno" placeholder="Buscar aluno…" value={query} onChange={(e) => setQuery(e.target.value)} className="wk-apply__search" />
        <div className="wk-pick">
          {visible.map((s) => (
            <label key={s.id}>
              <input type="checkbox" className="dc-check" checked={picked.has(s.id)} onChange={() => toggle(s.id)} />
              <Avatar src={s.avatar} name={s.name} />
              {s.name}
              <small>{s.planName ?? 'sem treino'}</small>
            </label>
          ))}
        </div>
      </div>
      {error ? <p className="dc-form-error">{error}</p> : null}
    </Drawer>
  );
}
