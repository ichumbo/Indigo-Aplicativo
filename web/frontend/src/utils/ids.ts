let counter = 0;

/** Gera id único no cliente; evita colisão de `Date.now()` ao adicionar itens no mesmo milissegundo. */
export function makeClientId(prefix: string): string {
  counter += 1;
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${counter}-${rand}`;
}
