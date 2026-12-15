import { memo, type Dispatch, type DragEvent, type PointerEvent as ReactPointerEvent } from 'react';
import type { DragMode, DragPayload } from './useTouchDrag';
import { Copy, GripVertical, Link2, Plus, Trash2, Unlink, X, CopyCheck } from 'lucide-react';
import type { EditorExercise, EditorSet } from './model';
import { uid } from './model';
import { ExerciseThumb } from '../components/ui/ExerciseThumb';
import type { EditorAction } from './editorReducer';

export const EX_MIME = 'application/x-dc-exercise';

interface Props {
  day: string;
  ex: EditorExercise;
  index: number;
  combo?: { pos: number; size: number; label: string };
  linkedToNext: boolean;
  hasNext: boolean;
  dropPos: 'before' | 'after' | null;
  dispatch: Dispatch<EditorAction>;
  requestFocus: (id: string) => void;
  onFocusEx: (key: string) => void;
  onDragOverCard: (key: string, pos: 'before' | 'after') => void;
  onDropCard: (e: DragEvent, key: string) => void;
  onTouchDrag: (e: ReactPointerEvent<HTMLElement>, p: DragPayload, mode: DragMode) => void;
}

const FIELDS: { field: keyof Omit<EditorSet, 'key'>; label: string; mode: 'numeric' | 'decimal' | 'text'; placeholder: string }[] = [
  { field: 'reps', label: 'Reps', mode: 'text', placeholder: '10' },
  { field: 'load', label: 'Carga (kg)', mode: 'decimal', placeholder: '—' },
  { field: 'rest', label: 'Descanso (s)', mode: 'numeric', placeholder: '60' },
  { field: 'rpe', label: 'RPE', mode: 'decimal', placeholder: '—' },
];

export const ExerciseCard = memo(function ExerciseCard({ day, ex, index, combo, linkedToNext, hasNext, dropPos, dispatch, requestFocus, onFocusEx, onDragOverCard, onDropCard, onTouchDrag }: Props) {
  const addSetAfter = (after: number) => {
    const key = uid('s');
    dispatch({ type: 'addSet', day, ex: ex.key, after, key });
    requestFocus(`${key}-reps`);
  };

  const cls = ['we-ex', combo && 'we-ex--combo', combo && combo.pos === 0 && 'we-ex--combo-first', combo && combo.pos === combo.size - 1 && 'we-ex--combo-last', dropPos && `we-ex--drop-${dropPos}`]
    .filter(Boolean)
    .join(' ');

  return (
    <li
      className={cls}
      data-ex={ex.key}
      onFocusCapture={() => onFocusEx(ex.key)}
      onDragOver={(e) => {
        const types = e.dataTransfer.types;
        if (!types.includes(EX_MIME) && !types.includes('application/x-dc-catalog')) return;
        e.preventDefault();
        const r = e.currentTarget.getBoundingClientRect();
        onDragOverCard(ex.key, e.clientY < r.top + r.height / 2 ? 'before' : 'after');
      }}
      onDrop={(e) => onDropCard(e, ex.key)}
    >
      <header className="we-ex__head">
        <button
          type="button"
          className="we-ex__grip"
          draggable
          title="Arraste para reordenar (no celular: segure e arraste; Alt + ↑/↓ pelo teclado)"
          onPointerDown={(e) => onTouchDrag(e, { kind: 'ex', key: ex.key }, 'handle')}
          aria-label={`Mover ${ex.name}. Use Alt + seta para cima ou para baixo`}
          onKeyDown={(e) => {
            if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
              e.preventDefault();
              dispatch({ type: 'moveExercise', day, ex: ex.key, to: e.key === 'ArrowUp' ? index - 1 : index + 2 });
              requestFocus(`grip-${ex.key}`);
            }
          }}
          data-focus={`grip-${ex.key}`}
          onDragStart={(e) => {
            e.dataTransfer.setData(EX_MIME, ex.key);
            e.dataTransfer.effectAllowed = 'move';
            const card = e.currentTarget.closest('li');
            if (card) e.dataTransfer.setDragImage(card, 24, 24);
          }}
        >
          <GripVertical size={16} />
        </button>
        <span className="we-ex__num">{index + 1}</span>
        <ExerciseThumb name={ex.name} group={ex.muscleGroup} size={44} className="we-ex__photo" />
        <div className="we-ex__title">
          <input
            className="we-ex__name"
            value={ex.name}
            aria-label={`Nome do exercício ${index + 1}`}
            onChange={(e) => dispatch({ type: 'updateExercise', day, ex: ex.key, patch: { name: e.target.value } })}
          />
          <small>
            {ex.muscleGroup}
            {combo ? <span className="we-ex__combo">{combo.label} · {String.fromCharCode(65 + combo.pos)}</span> : null}
          </small>
        </div>
        <div className="we-ex__actions">
          {hasNext ? (
            <button
              type="button"
              className={`dc-btn dc-btn--ghost dc-btn--sm dc-btn--icon${linkedToNext ? ' is-on' : ''}`}
              onClick={() => dispatch({ type: 'toggleSuperset', day, ex: ex.key })}
              aria-label={linkedToNext ? 'Desfazer superset com o próximo' : 'Superset com o próximo'}
              title={linkedToNext ? 'Desfazer superset' : 'Superset com o próximo'}
            >
              {linkedToNext ? <Unlink size={15} /> : <Link2 size={15} />}
            </button>
          ) : null}
          <button type="button" className="dc-btn dc-btn--ghost dc-btn--sm dc-btn--icon we-fill" onClick={() => dispatch({ type: 'fillSets', day, ex: ex.key })} aria-label="Copiar 1ª série para todas" title="Copiar 1ª série para todas">
            <CopyCheck size={15} />
          </button>
          <button type="button" className="dc-btn dc-btn--ghost dc-btn--sm dc-btn--icon" onClick={() => dispatch({ type: 'duplicateExercise', day, ex: ex.key })} aria-label="Duplicar exercício" title="Duplicar (⌘D)">
            <Copy size={15} />
          </button>
          <button type="button" className="dc-btn dc-btn--ghost dc-btn--sm dc-btn--icon we-danger" onClick={() => dispatch({ type: 'removeExercise', day, ex: ex.key })} aria-label="Remover exercício" title="Remover">
            <Trash2 size={15} />
          </button>
        </div>
      </header>

      <div className="we-sets" role="table" aria-label={`Séries de ${ex.name}`}>
        <div className="we-sets__row we-sets__row--head" role="row">
          <span role="columnheader">Série</span>
          {FIELDS.map((f) => (
            <span key={f.field} role="columnheader">{f.label}</span>
          ))}
          <span aria-hidden="true" />
        </div>
        {ex.sets.map((s, si) => (
          <div className="we-sets__row" role="row" key={s.key}>
            <span className="we-sets__n" role="cell">{si + 1}</span>
            {FIELDS.map((f) => (
              <input
                key={f.field}
                role="cell"
                className="we-cell"
                inputMode={f.mode}
                value={s[f.field]}
                placeholder={f.placeholder}
                data-focus={`${s.key}-${f.field}`}
                aria-label={`${f.label} da série ${si + 1}`}
                onChange={(e) => dispatch({ type: 'updateSet', day, ex: ex.key, set: s.key, field: f.field, value: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey) {
                    e.preventDefault();
                    addSetAfter(si);
                  }
                }}
              />
            ))}
            <button
              type="button"
              className="we-sets__rm"
              onClick={() => dispatch({ type: 'removeSet', day, ex: ex.key, set: s.key })}
              disabled={ex.sets.length <= 1}
              aria-label={`Remover série ${si + 1}`}
            >
              <X size={14} />
            </button>
          </div>
        ))}
        <button type="button" className="we-sets__add" onClick={() => addSetAfter(ex.sets.length - 1)}>
          <Plus size={14} /> Série <kbd className="dc-kbd">Enter</kbd>
        </button>
      </div>

      <div className="we-ex__meta">
        <label>
          <span>Cadência</span>
          <input className="we-cell" value={ex.tempo} placeholder="3-0-1-0" onChange={(e) => dispatch({ type: 'updateExercise', day, ex: ex.key, patch: { tempo: e.target.value } })} />
        </label>
        <label className="we-ex__obs">
          <span>Observação</span>
          <input className="we-cell" value={ex.observation} placeholder="Dica de execução para o aluno" onChange={(e) => dispatch({ type: 'updateExercise', day, ex: ex.key, patch: { observation: e.target.value } })} />
        </label>
      </div>
    </li>
  );
});
