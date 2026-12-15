export function Avatar({ src, name, large }: { src?: string | null; name: string; large?: boolean }) {
  const cls = `dc-avatar${large ? ' dc-avatar--lg' : ''}`;
  if (src) return <img className={cls} src={src} alt="" width={large ? 44 : 32} height={large ? 44 : 32} loading="lazy" />;
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
  return (
    <span className={cls} aria-hidden="true">
      {initials || '?'}
    </span>
  );
}
