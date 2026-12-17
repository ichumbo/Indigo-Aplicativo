/**
 * Onboarding Engine (Devstep) — tipos puros, sem dependência de UI, estilo ou produto.
 * Reutilizável em qualquer app React / React Native: os adaptadores de plataforma
 * (overlay, medição de alvos, navegação) ficam fora desta pasta.
 */

export type TourPlatform = "mobile" | "web";

export type TourPlacement = "auto" | "top" | "bottom";

/** Como o passo avança: botão "Próximo" ou quando o usuário faz a ação real. */
export type StepAdvance = "next" | "action";

export interface TourStep {
  /** Id único dentro do tour. */
  id: string;
  /** Chave do alvo (testID no mobile, data-tour na web). Sem alvo = balão centralizado. */
  target?: string;
  title: string;
  body: string;
  placement?: TourPlacement;
  advanceOn?: StepAdvance;
  /** Evento emitido pela interface que conclui o passo (ex.: "nav:students"). */
  actionEvent?: string;
  /** Texto curto do que fazer quando advanceOn = "action". */
  actionHint?: string;
  /** Permissões exigidas só para este passo (o passo some para quem não tem). */
  permissions?: string[];
}

export interface TourDefinition {
  id: string;
  /** Módulo funcional (dashboard, alunos, treinos...). Agrupa na central de tutoriais. */
  module: string;
  title: string;
  description: string;
  /** Tela/rota onde o tour roda (o adaptador compara com a rota atual). */
  screen: string;
  /** Caminho de navegação para abrir a tela do tour (central de tutoriais). */
  route?: string;
  /** Perfis que acessam a tela. Vazio = todos. */
  roles: string[];
  /** Permissões extras exigidas (todas). "*" no usuário libera tudo. */
  permissions?: string[];
  platforms: TourPlatform[];
  /** Versão do conteúdo. Subir a versão reabre o tour como "novidade". */
  version: number;
  /** Abre sozinho no primeiro acesso à tela. */
  autoStart?: boolean;
  /** Tour inicial (refazer pela central). */
  isIntro?: boolean;
  /** Marca como "novidade" a partir desta versão do app (ex.: "1.1.0"). */
  whatsNewSince?: string;
  /** Ordem na central. */
  order?: number;
  steps: TourStep[];
}

export type TourStatus = "not_started" | "in_progress" | "paused" | "completed" | "skipped";

export interface TourProgress {
  status: TourStatus;
  stepIndex: number;
  /** Versão do tour que gerou este progresso. */
  version: number;
  updatedAt: number;
}

export interface OnboardingState {
  schema: 1;
  userId: string;
  tours: Record<string, TourProgress>;
  /** Última versão do app vista (para "novidades"). */
  lastSeenAppVersion?: string;
  /** Tutoriais automáticos desligados pelo usuário. */
  autoStartDisabled?: boolean;
  updatedAt: number;
}

export interface OnboardingUser {
  id: string;
  role: string;
  permissions?: string[];
}

export interface ActiveTour {
  tourId: string;
  stepIndex: number;
}

/** Armazenamento chave/valor assíncrono (AsyncStorage, localStorage embrulhado...). */
export interface KeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

/** Sincronização opcional com backend. Falhas devem resolver null (offline-first). */
export interface RemoteSync {
  pull(userId: string): Promise<OnboardingState | null>;
  push(state: OnboardingState): Promise<void>;
}

export type OnboardingEventName =
  | "tour_started"
  | "tour_resumed"
  | "step_viewed"
  | "tour_paused"
  | "tour_skipped"
  | "tour_completed"
  | "tour_reset";

/** Evento de analytics sem dados sensíveis (só ids de tour/passo e perfil). */
export interface OnboardingEvent {
  name: OnboardingEventName;
  tourId: string;
  stepId?: string;
  stepIndex?: number;
  role: string;
  platform: TourPlatform;
}
