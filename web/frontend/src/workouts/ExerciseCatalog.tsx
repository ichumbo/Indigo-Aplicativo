import { memo, useDeferredValue, useMemo, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { DragMode, DragPayload } from './useTouchDrag';
import { Plus } from 'lucide-react';
import type { Exercise } from '../types';
import { SearchInput } from '../components/ui/SearchInput';
import { FilterPill } from '../components/ui/Pill';
import { ExerciseThumb } from '../components/ui/ExerciseThumb';

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export const CATALOG_MIME = 'application/x-dc-catalog';

export interface CatalogPick {
  name: string;
  muscleGroup: string;
  catalogId: string | null;
}

interface Props {
  exercises: Exercise[];
  onPick: (p: CatalogPick) => void;
  /** Rótulo do dia ativo, para o texto de ajuda. */
  target: string;
  /** Arrastar por toque (segurar e arrastar) para o treino. */
  onTouchDrag?: (e: ReactPointerEvent<HTMLElement>, p: DragPayload, mode: DragMode) => void;
}

const groupOf = (e: Exercise) => e.category || e.muscle_groups?.[0] || 'Geral';

export const ExerciseCatalog = memo(function ExerciseCatalog({ exercises, onPick, target, onTouchDrag }: Props) {
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('Todos');
  const deferred = useDeferredValue(query);

  const groups = useMemo(() => {
    const count = new Map<string, number>();
    for (const e of exercises) count.set(groupOf(e), (count.get(groupOf(e)) ?? 0) + 1);
    return [...count.entries()].toSorted((a, b) => b[1] - a[1]).map(([g]) => g);
  }, [exercises]);

  const indexed = useMemo(() => exercises.map((e) => ({ e, hay: norm(`${e.name} ${groupOf(e)} ${(e.muscle_groups ?? []).join(' ')} ${(e.tags ?? []).join(' ')}`) })), [exercises]);

  const list = useMemo(() => {
    const q = norm(deferred.trim());
    return indexed.filter(({ e, hay }) => (group === 'Todos' || groupOf(e) === group) && (!q || hay.includes(q))).map((x) => x.e);
  }, [indexed, deferred, group]);

  const pick = (e: Exercise) => onPick({ name: e.name, muscleGroup: groupOf(e), catalogId: e.id });
  const custom = query.trim();

  return (
    <div className="we-cat">
      <SearchInput
        label="Buscar exercício"
        placeholder="Buscar exercício…"
        value={query}
        data-catalog-search=""
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            if (list[0]) pick(list[0]);
            else if (custom) onPick({ name: custom, muscleGroup: group === 'Todos' ? 'Geral' : group, catalogId: null });
          }
          if (e.key === 'Escape') setQuery('');
        }}
      />
      <div className="we-cat__groups" role="group" aria-label="Grupo muscular">
        <FilterPill active={group === 'Todos'} onClick={() => setGroup('Todos')}>Todos</FilterPill>
        {groups.map((g) => (
          <FilterPill key={g} active={group === g} onClick={() => setGroup(g)}>
            {g}
          </FilterPill>
        ))}
      </div>
      <p className="we-cat__hint">
        {list.length} {list.length === 1 ? 'exercício' : 'exercícios'} · toque/clique ou arraste para <b>{target}</b>
      </p>
      <ul className="we-cat__list we-cat__grid">
        {list.map((e) => (
          <li key={e.id}>
            <button
              type="button"
              className="we-cat__item"
              draggable
              onDragStart={(ev) => {
                ev.dataTransfer.setData(CATALOG_MIME, JSON.stringify({ name: e.name, muscleGroup: groupOf(e), catalogId: e.id }));
                ev.dataTransfer.effectAllowed = 'copy';
              }}
              onPointerDown={onTouchDrag ? (ev) => onTouchDrag(ev, { kind: 'catalog', pick: { name: e.name, muscleGroup: groupOf(e), catalogId: e.id } }, 'longpress') : undefined}
              onClick={() => pick(e)}
              title={`Adicionar ${e.name}`}
            >
              <ExerciseThumb name={e.name} group={groupOf(e)} thumbnail_url={e.thumbnail_url} is_system={e.is_system} className="we-cat__photo" />
              <span className="we-cat__name">
                {e.name}
                <small>{groupOf(e)}</small>
              </span>
              <Plus size={14} aria-hidden="true" className="we-cat__plus" />
            </button>
          </li>
        ))}
        {list.length === 0 && custom ? (
          <li>
            <button type="button" className="we-cat__item we-cat__item--custom" onClick={() => onPick({ name: custom, muscleGroup: group === 'Todos' ? 'Geral' : group, catalogId: null })}>
              <Plus size={14} aria-hidden="true" />
              <span className="we-cat__name">
                Adicionar “{custom}”
                <small>Exercício personalizado</small>
              </span>
            </button>
          </li>
        ) : null}
      </ul>
    </div>
  );
});
