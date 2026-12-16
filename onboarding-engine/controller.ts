import {
  createEmptyState,
  filterToursForUser,
  findAutoStartTour,
  getProgress,
  isFinished,
  mergeStates,
  parseState,
  withProgress,
} from "./rules";
import type {
  ActiveTour,
  KeyValueStorage,
  OnboardingEvent,
  OnboardingEventName,
  OnboardingState,
  OnboardingUser,
  RemoteSync,
  TourDefinition,
  TourPlatform,
  TourStep,
} from "./types";

/** Tela coringa: tours que rodam em qualquer tela (ex.: tour inicial pela navegação). */
export const ANY_SCREEN = "*";

export interface OnboardingControllerOptions {
  registry: readonly TourDefinition[];
  platform: TourPlatform;
  storage: KeyValueStorage;
  remote?: RemoteSync | null;
  /** Prefixo de chave de armazenamento (ex.: "@dragoncorp/onboarding"). */
  namespace: string;
  appVersion?: string;
  onEvent?: (event: OnboardingEvent) => void;
  now?: () => number;
  /** Atraso do envio remoto (agrupa mudanças rápidas). */
  remoteDebounceMs?: number;
}

export interface OnboardingSnapshot {
  ready: boolean;
  user: OnboardingUser | null;
  state: OnboardingState | null;
  tours: TourDefinition[];
  active: ActiveTour | null;
  activeTour: TourDefinition | null;
  activeStep: TourStep | null;
  screen: string | null;
}

const EMPTY: OnboardingSnapshot = {
  ready: false,
  user: null,
  state: null,
  tours: [],
  active: null,
  activeTour: null,
  activeStep: null,
  screen: null,
};

export class OnboardingController {
  private opts: OnboardingControllerOptions;
  private snapshot: OnboardingSnapshot = EMPTY;
  private listeners = new Set<() => void>();
  private remoteTimer: ReturnType<typeof setTimeout> | null = null;
  private loadToken = 0;
  private pendingStart: { tourId: string; restart: boolean } | null = null;

  constructor(opts: OnboardingControllerOptions) {
    this.opts = opts;
  }

  // ---------- assinatura (useSyncExternalStore) ----------
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): OnboardingSnapshot => this.snapshot;

  private now() {
    return this.opts.now ? this.opts.now() : Date.now();
  }

  private storageKey(userId: string) {
    return `${this.opts.namespace}/${userId}`;
  }

  private set(patch: Partial<OnboardingSnapshot>) {
    const next = { ...this.snapshot, ...patch };
    const tour = next.active ? next.tours.find((t) => t.id === next.active!.tourId) ?? null : null;
    next.activeTour = tour;
    next.activeStep = tour && next.active ? tour.steps[next.active.stepIndex] ?? null : null;
    this.snapshot = next;
    this.listeners.forEach((l) => {
      try {
        l();
      } catch {
        /* ouvinte desmontado */
      }
    });
  }

  // ---------- ciclo de vida ----------
  /** Carrega o progresso do usuário (local primeiro, depois mescla o remoto). */
  async load(user: OnboardingUser): Promise<void> {
    const token = ++this.loadToken;
    const tours = filterToursForUser(this.opts.registry, user, this.opts.platform);
    let local: OnboardingState = createEmptyState(user.id, 0);
    try {
      local = parseState(await this.opts.storage.getItem(this.storageKey(user.id)), user.id) ?? local;
    } catch {
      /* armazenamento indisponível: segue com estado vazio */
    }
    if (token !== this.loadToken) return;
    this.set({ ready: true, user, tours, state: local, active: null });

    if (this.opts.remote) {
      try {
        const remote = await this.opts.remote.pull(user.id);
        if (token !== this.loadToken || !this.snapshot.state) return;
        const merged = mergeStates(this.snapshot.state, remote);
        if (merged !== this.snapshot.state) {
          this.set({ state: merged });
          await this.writeLocal(merged);
        }
        // Mudanças locais que não chegaram ao servidor (aba fechada, offline): reenvia.
        if (merged.updatedAt > 0 && (!remote || merged.updatedAt > remote.updatedAt)) this.scheduleRemote();
      } catch {
        /* offline: mantém local */
      }
    }
  }

  /** Logout: pausa o tour ativo (para retomar depois) e limpa a memória. */
  async unload(): Promise<void> {
    this.loadToken += 1;
    this.pendingStart = null;
    this.suspend();
    await this.flushRemote();
    this.set({ ...EMPTY });
  }

  // ---------- persistência ----------
  private async writeLocal(state: OnboardingState) {
    try {
      await this.opts.storage.setItem(this.storageKey(state.userId), JSON.stringify(state));
    } catch {
      /* sem espaço/permissão: ignora */
    }
  }

  private commit(state: OnboardingState, active: ActiveTour | null) {
    this.set({ state, active });
    void this.writeLocal(state);
    this.scheduleRemote();
  }

  private scheduleRemote() {
    if (!this.opts.remote) return;
    if (this.remoteTimer) clearTimeout(this.remoteTimer);
    this.remoteTimer = setTimeout(() => {
      this.remoteTimer = null;
      void this.pushRemote();
    }, this.opts.remoteDebounceMs ?? 1500);
  }

  private async pushRemote() {
    const state = this.snapshot.state;
    if (!state || !this.opts.remote) return;
    try {
      await this.opts.remote.push(state);
    } catch {
      /* offline: próxima mudança tenta de novo */
    }
  }

  async flushRemote(): Promise<void> {
    if (!this.remoteTimer) return;
    clearTimeout(this.remoteTimer);
    this.remoteTimer = null;
    await this.pushRemote();
  }

  private emitEvent(name: OnboardingEventName, tour: TourDefinition, stepIndex?: number) {
    const user = this.snapshot.user;
    if (!this.opts.onEvent || !user) return;
    try {
      this.opts.onEvent({
        name,
        tourId: tour.id,
        stepIndex,
        stepId: stepIndex === undefined ? undefined : tour.steps[stepIndex]?.id,
        role: user.role,
        platform: this.opts.platform,
      });
    } catch {
      /* analytics nunca quebra o fluxo */
    }
  }

  private findTour(tourId: string) {
    return this.snapshot.tours.find((t) => t.id === tourId) ?? null;
  }

  // ---------- comandos ----------
  /** Inicia ou retoma. restart=true volta ao passo 1. Retorna false se o usuário não tem acesso. */
  start(tourId: string, options: { restart?: boolean } = {}): boolean {
    const state = this.snapshot.state;
    const tour = this.findTour(tourId);
    if (!state || !tour) return false;
    if (this.snapshot.active && this.snapshot.active.tourId !== tourId) this.pause();
    const current = this.snapshot.state ?? state;
    const progress = getProgress(current, tour);
    const resume = !options.restart && (progress.status === "in_progress" || progress.status === "paused");
    const stepIndex = resume ? progress.stepIndex : 0;
    this.commit(withProgress(current, tour, "in_progress", stepIndex, this.now()), { tourId, stepIndex });
    this.emitEvent(resume ? "tour_resumed" : "tour_started", tour, stepIndex);
    this.emitEvent("step_viewed", tour, stepIndex);
    return true;
  }

  private goTo(stepIndex: number) {
    const { state, active } = this.snapshot;
    const tour = active ? this.findTour(active.tourId) : null;
    if (!state || !active || !tour) return;
    if (stepIndex >= tour.steps.length) {
      this.commit(withProgress(state, tour, "completed", tour.steps.length - 1, this.now()), null);
      this.emitEvent("tour_completed", tour);
      return;
    }
    const index = Math.max(0, stepIndex);
    this.commit(withProgress(state, tour, "in_progress", index, this.now()), { tourId: tour.id, stepIndex: index });
    this.emitEvent("step_viewed", tour, index);
  }

  next() {
    if (this.snapshot.active) this.goTo(this.snapshot.active.stepIndex + 1);
  }

  prev() {
    if (this.snapshot.active) this.goTo(this.snapshot.active.stepIndex - 1);
  }

  /** O usuário fez uma ação real na interface. Avança se o passo atual espera por ela. */
  notify(eventName: string): boolean {
    const step = this.snapshot.activeStep;
    if (!step || step.advanceOn !== "action" || step.actionEvent !== eventName) return false;
    this.next();
    return true;
  }

  /** Sai da tela do tour sem decisão do usuário: mantém "em andamento" para retomar ao voltar. */
  suspend() {
    const { state, active } = this.snapshot;
    if (!state || !active) return;
    this.set({ active: null });
  }

  /** Pausa guardando o passo exato (decisão do usuário: não reabre sozinho). */
  pause() {
    const { state, active } = this.snapshot;
    const tour = active ? this.findTour(active.tourId) : null;
    if (!state || !active || !tour) return;
    this.commit(withProgress(state, tour, "paused", active.stepIndex, this.now()), null);
    this.emitEvent("tour_paused", tour, active.stepIndex);
  }

  skip() {
    const { state, active } = this.snapshot;
    const tour = active ? this.findTour(active.tourId) : null;
    if (!state || !active || !tour) return;
    this.commit(withProgress(state, tour, "skipped", active.stepIndex, this.now()), null);
    this.emitEvent("tour_skipped", tour, active.stepIndex);
  }

  /** Volta um tour (ou todos) para "não iniciado". */
  reset(tourId?: string) {
    const state = this.snapshot.state;
    if (!state) return;
    let next = state;
    const targets = tourId ? this.snapshot.tours.filter((t) => t.id === tourId) : this.snapshot.tours;
    for (const tour of targets) {
      next = withProgress(next, tour, "not_started", 0, this.now());
      this.emitEvent("tour_reset", tour);
    }
    const active = this.snapshot.active && targets.some((t) => t.id === this.snapshot.active!.tourId) ? null : this.snapshot.active;
    this.commit({ ...next, autoStartDisabled: tourId ? next.autoStartDisabled : false }, active);
  }

  setAutoStartDisabled(disabled: boolean) {
    const state = this.snapshot.state;
    if (!state) return;
    this.commit({ ...state, autoStartDisabled: disabled, updatedAt: this.now() }, this.snapshot.active);
  }

  markAppVersionSeen() {
    const state = this.snapshot.state;
    const version = this.opts.appVersion;
    if (!state || !version || state.lastSeenAppVersion === version) return;
    this.commit({ ...state, lastSeenAppVersion: version, updatedAt: this.now() }, this.snapshot.active);
  }

  /**
   * Informa a tela atual. Se o tour ativo pertence a outra tela, pausa (retoma ao voltar).
   * Se não há tour ativo, abre o tour contextual da tela (primeiro acesso) ou retoma o pausado dela.
   */
  setScreen(screen: string, options: { autoStart?: boolean } = {}) {
    if (this.snapshot.screen !== screen) this.set({ screen });
    const pending = this.pendingStart;
    if (pending) {
      const tour = this.findTour(pending.tourId);
      if (!tour) this.pendingStart = null;
      else if (tour.screen === ANY_SCREEN || tour.screen === screen) {
        this.pendingStart = null;
        this.start(tour.id, { restart: pending.restart });
        return;
      }
    }
    const { active, state } = this.snapshot;
    if (active) {
      const tour = this.findTour(active.tourId);
      if (tour && tour.screen !== ANY_SCREEN && tour.screen !== screen) this.suspend();
      return;
    }
    if (!state || options.autoStart === false) return;
    const intro = this.snapshot.tours.find(
      (t) => t.isIntro && t.autoStart && (t.screen === ANY_SCREEN || t.screen === screen)
    );
    if (intro && !state.autoStartDisabled && ["not_started", "in_progress"].includes(getProgress(state, intro).status)) {
      this.start(intro.id);
      return;
    }
    const tour = findAutoStartTour(
      this.snapshot.tours.filter((t) => !t.isIntro),
      state,
      screen
    );
    if (tour) this.start(tour.id);
  }

  /**
   * Agenda um tour para abrir quando o usuário chegar na tela dele
   * (usado pela central de tutoriais antes de navegar).
   */
  requestStart(tourId: string, options: { restart?: boolean } = {}): boolean {
    const tour = this.findTour(tourId);
    if (!tour) return false;
    this.suspend();
    if (tour.screen === ANY_SCREEN || tour.screen === this.snapshot.screen) return this.start(tourId, options);
    this.pendingStart = { tourId, restart: Boolean(options.restart) };
    return true;
  }

  getProgressFor(tourId: string) {
    const tour = this.findTour(tourId);
    const state = this.snapshot.state;
    return tour && state ? getProgress(state, tour) : null;
  }

  isTourFinished(tourId: string) {
    const p = this.getProgressFor(tourId);
    return p ? isFinished(p.status) : false;
  }
}
