import { useCallback, useDeferredValue, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Dumbbell, MessageSquare, UserPlus, Users, ChevronRight, X, RotateCw } from 'lucide-react';
import { useWorkspace } from '../workspace/WorkspaceContext';
import { relativeDays, shortDate, type StudentRow } from '../workspace/derive';
import { SEVERITY_TONE } from '../workspace/actions';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { buttonClass } from '../components/ui/buttonClass';
import { SearchInput } from '../components/ui/SearchInput';
import { FilterPill, Pill } from '../components/ui/Pill';
import { DataTable, type Column } from '../components/ui/DataTable';
import { Avatar } from '../components/ui/Avatar';
import { EmptyState } from '../components/ui/EmptyState';
import { useToast } from '../components/ui/Toast';
import { NewStudentDrawer } from '../components/students/NewStudentDrawer';
import { Skeleton, SkeletonCard } from '../components/ui/Skeleton';

type FilterId = 'all' | 'active' | 'inactive' | 'attention' | 'feedback' | 'expiring' | 'absent' | 'reassess';

const FILTERS: { id: FilterId; label: string; test: (s: StudentRow) => boolean }[] = [
  { id: 'all', label: 'Todos', test: () => true },
  { id: 'active', label: 'Ativos', test: (s) => s.active },
  { id: 'attention', label: 'Precisa de atenção', test: (s) => s.reasons.some((r) => r.severity !== 'neutral') },
  { id: 'feedback', label: 'Feedback pendente', test: (s) => s.reasons.some((r) => r.key === 'feedback' || r.key === 'pain') },
  { id: 'expiring', label: 'Treino vencendo', test: (s) => s.reasons.some((r) => r.key === 'expiring' || r.key === 'expired' || r.key === 'no-workout') },
  { id: 'absent', label: 'Parados', test: (s) => s.reasons.some((r) => r.key === 'absent') },
  { id: 'reassess', label: 'Reavaliação', test: (s) => s.reasons.some((r) => r.key === 'reassess') },
  { id: 'inactive', label: 'Inativos', test: (s) => !s.active },
];

function isFilter(v: string | null): v is FilterId {
  return FILTERS.some((f) => f.id === v);
}

function StatusCell({ s }: { s: StudentRow }) {
  if (!s.active) return <Pill dot>Inativo</Pill>;
  const top = s.reasons.find((r) => r.severity !== 'neutral');
  return top ? <Pill tone={SEVERITY_TONE[top.severity]} dot>{top.label}</Pill> : <Pill tone="success" dot>Em dia</Pill>;
}

function ExpiryCell({ s }: { s: StudentRow }) {
  if (!s.validUntil) return <span className="dc-faint">—</span>;
  const d = s.daysToExpire ?? 0;
  const tone = d < 0 ? 'var(--dc-danger)' : d <= 15 ? 'var(--dc-warning)' : 'var(--dc-text-2)';
  return (
    <span className="dc-num" style={{ color: tone }}>
      {shortDate(s.validUntil)} <span className="dc-faint">· {d < 0 ? `${-d}d atrás` : `${d}d`}</span>
    </span>
  );
}

export function StudentsTablePage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const { students, loading, error, refresh } = useWorkspace();
  const [query, setQuery] = useState(params.get('search') ?? '');
  const deferredQuery = useDeferredValue(query);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());

  const filterParam = params.get('filtro');
  const filter: FilterId = isFilter(filterParam) ? filterParam : 'all';
  const drawerOpen = params.get('novo') === '1';

  const updateParam = useCallback(
    (key: string, value: string | null) =>
      setParams(
        (cur) => {
          const next = new URLSearchParams(cur);
          if (value === null) next.delete(key);
          else next.set(key, value);
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );

  const counts = useMemo(() => {
    const out = {} as Record<FilterId, number>;
    for (const f of FILTERS) out[f.id] = students.filter(f.test).length;
    return out;
  }, [students]);

  const rows = useMemo(() => {
    const test = FILTERS.find((f) => f.id === filter)!.test;
    const q = deferredQuery.trim().toLowerCase();
    return students.filter((s) => test(s) && (!q || s.searchText.includes(q)));
  }, [students, filter, deferredQuery]);

  const columns = useMemo<Column<StudentRow>[]>(
    () => [
      {
        key: 'name',
        header: 'Aluno',
        sortValue: (s) => s.name,
        render: (s) => (
          <div className="dc-student-cell">
            <Avatar src={s.avatar} name={s.name} />
            <div style={{ minWidth: 0 }}>
              <Link to={`/alunos/${s.id}`}>{s.name}</Link>
              <small>{s.goal || 'Sem objetivo definido'}</small>
            </div>
          </div>
        ),
      },
      {
        key: 'plan',
        header: 'Treino atual',
        sortValue: (s) => s.planName ?? '',
        render: (s) => (s.planName ? <span>{s.planName}</span> : <span className="dc-faint">Sem treino ativo</span>),
      },
      { key: 'status', header: 'Status', sortValue: (s) => -s.priority, render: (s) => <StatusCell s={s} /> },
      {
        key: 'activity',
        header: 'Última atividade',
        sortValue: (s) => s.daysSinceActivity ?? 9999,
        render: (s) => (
          <span className="dc-num" style={{ color: (s.daysSinceActivity ?? 99) >= 7 ? 'var(--dc-warning)' : undefined }}>
            {relativeDays(s.daysSinceActivity)}
          </span>
        ),
      },
      { key: 'expiry', header: 'Vencimento', sortValue: (s) => s.daysToExpire ?? 9999, render: (s) => <ExpiryCell s={s} /> },
      {
        key: 'adherence',
        header: 'Adesão',
        align: 'right',
        sortValue: (s) => s.adherence ?? -1,
        render: (s) => <span className="dc-num">{s.adherence !== null ? `${s.adherence}%` : '—'}</span>,
      },
      {
        key: 'actions',
        header: '',
        align: 'right',
        render: (s) => (
          <div className="dc-row-actions">
            <Link to={`/treinos/novo?studentId=${s.id}`} className={buttonClass('ghost', 'sm', true)} aria-label={`Montar treino para ${s.name}`} title="Montar treino">
              <Dumbbell size={15} />
            </Link>
            <Link to={`/mensagens?studentId=${s.id}`} className={buttonClass('ghost', 'sm', true)} aria-label={`Mensagem para ${s.name}`} title="Mensagem">
              <MessageSquare size={15} />
            </Link>
            <Link to={`/alunos/${s.id}`} className={buttonClass('ghost', 'sm', true)} aria-label={`Abrir ficha de ${s.name}`} title="Abrir ficha">
              <ChevronRight size={16} />
            </Link>
          </div>
        ),
      },
    ],
    [],
  );

  const selectedIds = useMemo(() => [...selected].filter((id) => rows.some((r) => r.id === id)), [selected, rows]);

  if (loading) {
    return (
      <div role="status" aria-live="polite" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <span className="dc-sr-only">Carregando alunos…</span>
        <Skeleton width={160} height={28} radius={10} />
        <Skeleton width={120} height={14} />
        <Skeleton height={38} radius={12} style={{ marginTop: 8 }} />
        <SkeletonCard lines={8} height={420} />
      </div>
    );
  }

  return (
    <>
      <div className="dc-page-head" data-tour="students.head">
        <div>
          <h1 className="dc-page-title">Alunos</h1>
          <p className="dc-page-sub">
            {rows.length} de {students.length} {students.length === 1 ? 'aluno' : 'alunos'}
          </p>
        </div>
        {/* "Novo aluno" é a ação primária do topo nesta rota. */}
      </div>

      <div className="dc-toolbar">
        <SearchInput
          className="dc-toolbar__search"
          label="Buscar alunos"
          placeholder="Buscar por nome, objetivo ou treino…"
          shortcut="/"
          data-page-search=""
          data-tour="students.search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setQuery('');
          }}
        />
        <div className="dc-filters" role="group" aria-label="Filtros">
          {FILTERS.map((f) => (
            <FilterPill key={f.id} active={filter === f.id} count={counts[f.id]} onClick={() => updateParam('filtro', f.id === 'all' ? null : f.id)}>
              {f.label}
            </FilterPill>
          ))}
        </div>
      </div>

      {error ? (
        <div className="dc-retry" role="alert">
          <p className="dc-form-error" style={{ margin: 0 }}>{error}</p>
          <Button size="sm" icon={<RotateCw size={14} />} onClick={() => void refresh()}>
            Tentar de novo
          </Button>
        </div>
      ) : null}

      <Card flush>
        {rows.length === 0 ? (
          <EmptyState
            icon={<Users size={20} />}
            title={students.length === 0 ? 'Nenhum aluno ainda' : 'Nenhum aluno neste filtro'}
            text={students.length === 0 ? 'Cadastre o primeiro aluno para começar a montar treinos.' : 'Troque o filtro ou limpe a busca.'}
            action={
              students.length === 0 ? (
                <Button variant="primary" icon={<UserPlus size={16} />} onClick={() => updateParam('novo', '1')}>Novo aluno</Button>
              ) : (
                <Button onClick={() => { setQuery(''); updateParam('filtro', null); }}>Limpar filtros</Button>
              )
            }
          />
        ) : (
          <>
            <div className="dc-table-desktop">
              <DataTable label="Lista de alunos" rows={rows} columns={columns} rowId={(s) => s.id} selected={selected} onSelectedChange={setSelected} initialSort={{ key: 'status', dir: 'asc' }} />
            </div>
            <div className="dc-cards-mobile">
              {rows.map((s) => (
                <div className="dc-mcard" key={s.id}>
                  <input
                    type="checkbox"
                    className="dc-check"
                    aria-label={`Selecionar ${s.name}`}
                    checked={selected.has(s.id)}
                    onChange={() =>
                      setSelected((cur) => {
                        const next = new Set(cur);
                        if (next.has(s.id)) next.delete(s.id);
                        else next.add(s.id);
                        return next;
                      })
                    }
                  />
                  <Avatar src={s.avatar} name={s.name} large />
                  <Link to={`/alunos/${s.id}`} style={{ minWidth: 0, color: 'inherit', textDecoration: 'none' }}>
                    <span style={{ display: 'block', fontWeight: 700, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.name}</span>
                    <span className="dc-faint" style={{ display: 'block', fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {s.planName ?? 'Sem treino'} · {relativeDays(s.daysSinceActivity)}
                    </span>
                  </Link>
                  <StatusCell s={s} />
                </div>
              ))}
            </div>
          </>
        )}
      </Card>

      {selectedIds.length > 0 ? (
        <div className="dc-bulkbar" role="region" aria-label="Ações em massa">
          <span>{selectedIds.length} {selectedIds.length === 1 ? 'selecionado' : 'selecionados'}</span>
          <Button size="sm" icon={<MessageSquare size={14} />} onClick={() => navigate(`/mensagens?para=${selectedIds.join(',')}`)}>
            Mensagem
          </Button>
          <Button size="sm" variant="primary" icon={<Dumbbell size={14} />} onClick={() => navigate(`/treinos?aplicarPara=${selectedIds.join(',')}`)}>
            Aplicar modelo
          </Button>
          <Button size="sm" variant="ghost" iconOnly aria-label="Limpar seleção" onClick={() => setSelected(new Set())}>
            <X size={14} />
          </Button>
        </div>
      ) : null}

      <NewStudentDrawer
        open={drawerOpen}
        onClose={() => updateParam('novo', null)}
        onCreated={(id, name) => {
          updateParam('novo', null);
          toast.show(`${name} cadastrado.`);
          void refresh();
          if (id) navigate(`/alunos/${id}`);
        }}
      />
    </>
  );
}
