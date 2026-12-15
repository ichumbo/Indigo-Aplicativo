import type { CSSProperties } from 'react';

/** Bloco cinza animado. Use no lugar de spinner enquanto o dado chega. */
export function Skeleton({ width = '100%', height = 14, radius = 8, style }: { width?: number | string; height?: number | string; radius?: number; style?: CSSProperties }) {
  return <span className="dc-skel" aria-hidden="true" style={{ width, height, borderRadius: radius, ...style }} />;
}

export function SkeletonCard({ lines = 3, height }: { lines?: number; height?: number }) {
  return (
    <div className="dc-card dc-skel-card" aria-hidden="true" style={height ? { minHeight: height } : undefined}>
      <Skeleton width="40%" height={16} />
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} width={`${90 - i * 12}%`} />
      ))}
    </div>
  );
}

/** Fallback de rota: esqueleto genérico de página (cabeçalho + 2 colunas). */
export function RouteFallback() {
  return (
    <div className="dc-route-skel" role="status" aria-live="polite">
      <span className="dc-sr-only">Carregando…</span>
      <Skeleton width={260} height={28} radius={10} />
      <Skeleton width={180} height={14} />
      <div className="dc-route-skel__grid">
        <SkeletonCard lines={4} height={220} />
        <SkeletonCard lines={3} height={220} />
      </div>
    </div>
  );
}
