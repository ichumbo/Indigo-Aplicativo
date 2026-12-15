import { useCallback, useState } from 'react';

const KEY = 'dc_sidebar_collapsed_v1';

function read(key: string, fallback: boolean) {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v === '1';
  } catch {
    return fallback;
  }
}

/** Booleano persistido em localStorage (sidebar recolhida, grupos abertos). */
export function usePersistedFlag(key: string, fallback: boolean) {
  const [value, setValue] = useState(() => read(key, fallback));
  const toggle = useCallback(() => {
    setValue((v) => {
      try {
        localStorage.setItem(key, v ? '0' : '1');
      } catch {
        /* modo privado: só em memória */
      }
      return !v;
    });
  }, [key]);
  return [value, toggle] as const;
}

export const useSidebarCollapsed = () => usePersistedFlag(KEY, false);
