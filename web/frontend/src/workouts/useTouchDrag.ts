import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import type { CatalogPick } from './ExerciseCatalog';

/**
 * Arrastar por toque/caneta com Pointer Events (o mouse continua no drag nativo do HTML5).
 * - Alça (`handle`): começa ao mover alguns px ou segurar ~150 ms (a alça tem touch-action: none).
 * - Itens roláveis (`longpress`): só começa após segurar ~350 ms parado; mexer antes = rolagem normal.
 * - Fantasma segue o dedo, alvo calculado por elementFromPoint, auto-scroll perto das bordas.
 */
export type DragPayload = { kind: 'ex'; key: string } | { kind: 'catalog'; pick: CatalogPick };
export type DropTarget = { key: string; pos: 'before' | 'after' } | null;
export type DragMode = 'handle' | 'longpress';

interface Handlers {
  onOver: (t: DropTarget) => void;
  onDrop: (t: DropTarget, p: DragPayload) => void;
}

const LONGPRESS_MS = 350;
const HANDLE_MS = 150;
const SLOP = 8;
const EDGE = 80;
const MAX_SPEED = 18;

function scrollParent(el: Element | null): HTMLElement {
  for (let n = el?.parentElement; n; n = n.parentElement) {
    const oy = getComputedStyle(n).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && n.scrollHeight > n.clientHeight) return n;
  }
  return (document.scrollingElement as HTMLElement) ?? document.documentElement;
}

function targetAt(x: number, y: number): DropTarget {
  const hit = document.elementFromPoint(x, y);
  if (!hit) return null;
  const end = hit.closest('.we-drop');
  if (end) return { key: '__end', pos: 'after' };
  const card = hit.closest<HTMLElement>('[data-ex]');
  if (!card || !card.closest('.we-list')) return null;
  const r = card.getBoundingClientRect();
  return { key: card.dataset.ex!, pos: y < r.top + r.height / 2 ? 'before' : 'after' };
}

export function useTouchDrag(handlers: Handlers) {
  const ref = useRef(handlers);
  useEffect(() => {
    ref.current = handlers;
  });
  const cleanupRef = useRef<(() => void) | null>(null);
  useEffect(() => () => cleanupRef.current?.(), []);

  return useCallback((e: ReactPointerEvent<HTMLElement>, payload: DragPayload, mode: DragMode) => {
    if (e.pointerType === 'mouse' || !e.isPrimary) return;
    cleanupRef.current?.();
    const pointerId = e.pointerId;
    const startX = e.clientX;
    const startY = e.clientY;
    const source = (e.currentTarget.closest('li') as HTMLElement | null) ?? e.currentTarget;
    let x = startX;
    let y = startY;
    let active = false;
    let ghost: HTMLElement | null = null;
    let offX = 0;
    let offY = 0;
    let raf = 0;
    let over: DropTarget = null;
    let scroller: HTMLElement | null = null;
    // auto-scroll só depois que o dedo saiu do ponto inicial (evita rolar ao começar perto da borda)
    let armed = false;

    const setOver = (t: DropTarget) => {
      if (t?.key === over?.key && t?.pos === over?.pos) return;
      over = t;
      ref.current.onOver(t);
    };
    const place = () => {
      if (ghost) ghost.style.transform = `translate3d(${x - offX}px, ${y - offY}px, 0)`;
    };
    const tick = () => {
      if (!active || !scroller) return;
      if (!armed) {
        raf = requestAnimationFrame(tick);
        return;
      }
      const h = window.innerHeight;
      let dy = 0;
      if (y < EDGE) dy = -Math.ceil(((EDGE - y) / EDGE) * MAX_SPEED);
      else if (y > h - EDGE) dy = Math.ceil(((y - (h - EDGE)) / EDGE) * MAX_SPEED);
      if (dy) {
        scroller.scrollBy(0, dy);
        setOver(targetAt(x, y));
      }
      raf = requestAnimationFrame(tick);
    };
    const activate = () => {
      if (active) return;
      active = true;
      const r = source.getBoundingClientRect();
      offX = Math.min(startX - r.left, 48);
      offY = Math.min(startY - r.top, 28);
      ghost = source.cloneNode(true) as HTMLElement;
      ghost.removeAttribute('data-ex');
      ghost.classList.add('we-ghost');
      ghost.setAttribute('aria-hidden', 'true');
      ghost.style.width = `${Math.min(r.width, 360)}px`;
      document.body.appendChild(ghost);
      place();
      source.classList.add('is-touch-dragging');
      document.body.classList.add('we-tdragging');
      if (payload.kind === 'catalog') document.body.classList.add('we-tdrag-catalog');
      scroller = scrollParent(document.querySelector('.we-list'));
      navigator.vibrate?.(10);
      setOver(targetAt(x, y));
      raf = requestAnimationFrame(tick);
    };
    const timer = window.setTimeout(activate, mode === 'handle' ? HANDLE_MS : LONGPRESS_MS);

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      x = ev.clientX;
      y = ev.clientY;
      if (!active) {
        const dist = Math.hypot(x - startX, y - startY);
        if (dist > SLOP) {
          if (mode === 'handle') activate();
          else cleanup();
        }
        return;
      }
      if (!armed && Math.abs(y - startY) > 24) armed = true;
      place();
      setOver(targetAt(x, y));
    };
    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const wasActive = active;
      const t = active ? targetAt(x, y) : null;
      cleanup();
      if (wasActive) ref.current.onDrop(t, payload);
    };
    const onCancel = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      cleanup();
    };
    // impede a rolagem nativa enquanto arrasta (o auto-scroll assume)
    const onTouchMove = (ev: TouchEvent) => {
      if (active && ev.cancelable) ev.preventDefault();
    };
    const onContext = (ev: Event) => ev.preventDefault();
    // após arrastar, o "click" sintético não deve adicionar o exercício de novo
    const onClick = (ev: Event) => {
      if (!(ev.target instanceof Node) || !source.contains(ev.target)) return;
      ev.stopPropagation();
      ev.preventDefault();
    };

    function cleanup() {
      window.clearTimeout(timer);
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('touchmove', onTouchMove);
      source.removeEventListener('contextmenu', onContext);
      if (active) {
        window.addEventListener('click', onClick, { capture: true });
        window.setTimeout(() => window.removeEventListener('click', onClick, { capture: true }), 400);
      }
      ghost?.remove();
      ghost = null;
      source.classList.remove('is-touch-dragging');
      document.body.classList.remove('we-tdragging', 'we-tdrag-catalog');
      if (over) {
        over = null;
        ref.current.onOver(null);
      }
      active = false;
      cleanupRef.current = null;
    }

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    source.addEventListener('contextmenu', onContext);
    cleanupRef.current = cleanup;
  }, []);
}
