import { memo, useState } from 'react';
import { exerciseImage, groupImageFor, groupInitial, type MediaSource } from '../../workouts/exerciseMedia';

interface Props extends MediaSource {
  group?: string | null;
  /** Tamanho em px (quadrado). Omitido = ocupa o contêiner com aspect-ratio 4/3. */
  size?: number;
  className?: string;
}

/** Foto do exercício com tamanho fixo (sem salto de layout) e fallback neutro com a inicial do grupo. */
export const ExerciseThumb = memo(function ExerciseThumb({ name, thumbnail_url, is_system, group, size, className }: Props) {
  const own = exerciseImage({ name, thumbnail_url, is_system });
  const generic = groupImageFor(group);
  // cadeia: foto do exercício > foto genérica do grupo > inicial
  const [failed, setFailed] = useState<string[]>([]);
  const src = [own, generic].find((u): u is string => !!u && !failed.includes(u)) ?? null;
  const isGeneric = !!src && src === generic && src !== own;
  const style = size ? { width: size, height: size } : undefined;
  const cls = ['dc-exthumb', size ? 'dc-exthumb--fixed' : '', isGeneric ? 'dc-exthumb--generic' : '', className].filter(Boolean).join(' ');
  if (!src) {
    return (
      <span className={`${cls} dc-exthumb--empty`} style={style} role="img" aria-label={`${name} (sem foto)`}>
        {groupInitial(group)}
      </span>
    );
  }
  return (
    <span className={cls} style={style}>
      <img key={src} src={src} alt={isGeneric ? `${name} (foto ilustrativa do grupo)` : name} loading="lazy" decoding="async" draggable={false} onError={() => setFailed((f) => [...f, src])} />
    </span>
  );
});

/** Colagem das primeiras fotos (cards de modelos / treinos). */
export function ExerciseCollage({ items, max = 4 }: { items: { name: string; group?: string | null; thumbnail_url?: string | null }[]; max?: number }) {
  const shown = items.slice(0, max);
  if (shown.length === 0) return <span className="dc-collage dc-collage--empty" aria-hidden="true" />;
  return (
    <span className="dc-collage" data-count={shown.length}>
      {shown.map((it, i) => (
        <ExerciseThumb key={`${it.name}-${i}`} name={it.name} group={it.group} thumbnail_url={it.thumbnail_url} />
      ))}
    </span>
  );
}
