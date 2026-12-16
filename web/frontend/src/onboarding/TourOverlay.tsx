import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, Hand, Pause, CircleCheck } from 'lucide-react';
import { findTourElement, useOnboardingController, useOnboardingSnapshot } from './context';

type Rect = { top: number; left: number; width: number; height: number };

const PAD = 6;
const GAP = 12;
const TARGET_WAIT_MS = 1500;

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

function isTyping(el: EventTarget | null) {
  return el instanceof HTMLElement && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));
}

/** Spotlight do elemento real + balão. O recorte deixa o clique passar para o alvo. */
export function TourOverlay() {
  const c = useOnboardingController();
  const snap = useOnboardingSnapshot();
  const [measured, setMeasured] = useState<{ key: string | null; rect: Rect | null; resolved: boolean }>({ key: null, rect: null, resolved: false });
  const [viewport, setViewport] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  const [done, setDone] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const primaryRef = useRef<HTMLButtonElement>(null);
  const prevFocus = useRef<HTMLElement | null>(null);

  const tour = snap.activeTour;
  const step = snap.activeStep;
  const stepIndex = snap.active?.stepIndex ?? 0;
  const stepKey = tour && step ? `${tour.id}:${step.id}` : null;
  const current = measured.key === stepKey ? measured : null;
  const rect = step?.target ? current?.rect ?? null : null;
  const resolved = step ? !step.target || Boolean(current?.resolved) : false;

  // Localiza o alvo, rola até ele e acompanha scroll/resize.
  useEffect(() => {
    if (!step?.target || !stepKey) return;
    const started = Date.now();
    let scrolled = false;
    const measure = () => {
      const el = findTourElement(step.target!);
      if (!el) {
        if (Date.now() - started > TARGET_WAIT_MS) setMeasured((p) => (p.key === stepKey && p.resolved && !p.rect ? p : { key: stepKey, rect: null, resolved: true }));
        return;
      }
      const r = el.getBoundingClientRect();
      const outside = r.top < 0 || r.bottom > window.innerHeight;
      if (outside && !scrolled) {
        scrolled = true;
        el.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
      }
      const next = { top: r.top, left: r.left, width: r.width, height: r.height };
      setMeasured((p) =>
        p.key === stepKey && p.rect && Math.abs(p.rect.top - next.top) < 0.5 && Math.abs(p.rect.left - next.left) < 0.5 && p.rect.width === next.width && p.rect.height === next.height
          ? p
          : { key: stepKey, rect: next, resolved: true }
      );
    };
    measure();
    const timer = window.setInterval(measure, 250);
    window.addEventListener('scroll', measure, true);
    window.addEventListener('resize', measure);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('scroll', measure, true);
      window.removeEventListener('resize', measure);
    };
  }, [step, stepKey]);

  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Foco no balão a cada passo (leitor de tela e teclado); devolve o foco ao sair.
  useLayoutEffect(() => {
    if (!stepKey || !resolved) return;
    if (!prevFocus.current && document.activeElement instanceof HTMLElement) prevFocus.current = document.activeElement;
    primaryRef.current?.focus({ preventScroll: true });
  }, [stepKey, resolved]);
  useEffect(() => {
    if (stepKey) return;
    prevFocus.current?.focus?.({ preventScroll: true });
    prevFocus.current = null;
  }, [stepKey]);

  // Conclusão: aviso discreto.
  const lastTourRef = useRef<string | null>(null);
  useEffect(() => {
    if (tour) {
      lastTourRef.current = tour.id;
      return;
    }
    const finished = lastTourRef.current;
    lastTourRef.current = null;
    if (finished && c.getProgressFor(finished)?.status === 'completed') {
      setDone(true);
      const t = window.setTimeout(() => setDone(false), 1800);
      return () => window.clearTimeout(t);
    }
  }, [tour, c]);

  // Teclado: → / Enter próximo, ← voltar, Esc pausa, Tab preso no balão.
  useEffect(() => {
    if (!stepKey) return;
    const onKey = (e: KeyboardEvent) => {
      const inCard = cardRef.current?.contains(e.target as Node);
      if (e.key === 'Escape') {
        e.preventDefault();
        c.pause();
      } else if (e.key === 'ArrowRight' && !isTyping(e.target)) {
        e.preventDefault();
        c.next();
      } else if (e.key === 'ArrowLeft' && !isTyping(e.target)) {
        e.preventDefault();
        c.prev();
      } else if (e.key === 'Tab' && cardRef.current) {
        const items = cardRef.current.querySelectorAll<HTMLElement>('button');
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (!inCard) {
          e.preventDefault();
          first.focus();
        } else if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [c, stepKey]);

  if (!tour || !step || !resolved) {
    return done
      ? createPortal(
          <div className="dc-tour-toast" role="status">
            <CircleCheck size={16} aria-hidden="true" /> Tutorial concluído
          </div>,
          document.body
        )
      : null;
  }

  const total = tour.steps.length;
  const isLast = stepIndex >= total - 1;
  const waitsAction = step.advanceOn === 'action';
  const { w: vw, h: vh } = viewport;
  const hole = rect
    ? { top: Math.max(0, rect.top - PAD), left: Math.max(0, rect.left - PAD), width: rect.width + PAD * 2, height: rect.height + PAD * 2 }
    : null;

  const cardW = Math.min(360, vw - 32);
  const cardStyle: React.CSSProperties = { width: cardW };
  if (hole) {
    const spaceRight = vw - (hole.left + hole.width);
    const besideRight = hole.height > vh * 0.5 || (hole.left < 300 && spaceRight > cardW + GAP * 2 && vw >= 900);
    if (besideRight && spaceRight > cardW + GAP * 2) {
      cardStyle.left = hole.left + hole.width + GAP;
      cardStyle.top = Math.min(Math.max(16, hole.top), vh - 260);
    } else {
      cardStyle.left = Math.min(Math.max(16, hole.left + hole.width / 2 - cardW / 2), vw - cardW - 16);
      if (hole.top + hole.height / 2 < vh / 2) cardStyle.top = Math.min(hole.top + hole.height + GAP, vh - 260);
      else cardStyle.bottom = Math.max(vh - hole.top + GAP, 16);
    }
  } else {
    cardStyle.left = (vw - cardW) / 2;
    cardStyle.top = Math.max(80, vh / 2 - 140);
  }

  const titleId = `dc-tour-title-${step.id}`;

  return createPortal(
    <div className="dc-tour" data-reduced={prefersReducedMotion() ? 'true' : undefined}>
      {hole ? (
        <>
          <div className="dc-tour__scrim" style={{ top: 0, left: 0, right: 0, height: hole.top }} />
          <div className="dc-tour__scrim" style={{ top: hole.top + hole.height, left: 0, right: 0, bottom: 0 }} />
          <div className="dc-tour__scrim" style={{ top: hole.top, left: 0, width: hole.left, height: hole.height }} />
          <div className="dc-tour__scrim" style={{ top: hole.top, left: hole.left + hole.width, right: 0, height: hole.height }} />
          <div className="dc-tour__ring" style={hole} aria-hidden="true" />
        </>
      ) : (
        <div className="dc-tour__scrim" style={{ inset: 0 }} />
      )}

      <div
        key={stepKey}
        ref={cardRef}
        className="dc-tour__card"
        style={cardStyle}
        role="dialog"
        aria-modal="false"
        aria-labelledby={titleId}
        aria-describedby={`${titleId}-body`}
      >
        <div className="dc-tour__head">
          <span className="dc-tour__count" aria-label={`Passo ${stepIndex + 1} de ${total}`}>
            {String(stepIndex + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
          </span>
          <button type="button" className="dc-tour__icon" onClick={() => c.pause()} aria-label="Pausar tutorial (Esc)">
            <Pause size={14} aria-hidden="true" />
          </button>
        </div>
        <div className="dc-tour__progress" aria-hidden="true">
          {tour.steps.map((s, i) => (
            <span key={s.id} data-on={i <= stepIndex ? 'true' : undefined} />
          ))}
        </div>
        <h2 id={titleId} className="dc-tour__title" aria-live="polite">
          {step.title}
        </h2>
        <p id={`${titleId}-body`} className="dc-tour__body">
          {step.body}
        </p>
        {waitsAction && step.actionHint ? (
          <p className="dc-tour__hint">
            <Hand size={14} aria-hidden="true" /> {step.actionHint}
          </p>
        ) : null}
        <div className="dc-tour__actions">
          <button type="button" className="dc-tour__skip" onClick={() => c.skip()}>
            Pular
          </button>
          <div className="dc-tour__right">
            {stepIndex > 0 ? (
              <button type="button" className="dc-tour__back" onClick={() => c.prev()} aria-label="Passo anterior">
                <ChevronLeft size={16} aria-hidden="true" />
              </button>
            ) : null}
            <button
              ref={primaryRef}
              type="button"
              className={`dc-tour__next${waitsAction ? ' dc-tour__next--ghost' : ''}`}
              onClick={() => c.next()}
              aria-label={isLast ? 'Concluir tutorial' : waitsAction ? 'Avançar sem fazer a ação' : 'Próximo passo'}
            >
              {isLast ? 'Concluir' : waitsAction ? 'Avançar' : 'Próximo'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
