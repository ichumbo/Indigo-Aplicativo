import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

/** React.lazy para módulos com export nomeado (as páginas não têm default export). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyPage<M extends Record<K, ComponentType<any>>, K extends keyof M>(loader: () => Promise<M>, name: K): LazyExoticComponent<M[K]> {
  return lazy(async () => ({ default: (await loader())[name] }));
}
