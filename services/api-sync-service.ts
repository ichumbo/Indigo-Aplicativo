/**
 * DragonCorp Central Sync Service
 * Conecta o aplicativo Mobile ao Backend Central Laravel (Web + Mobile).
 * Resiliente a offline: mantém AsyncStorage como persistência local e sincroniza
 * automaticamente via API REST (/api/v1/sync).
 */

export interface SyncConfig {
  baseUrl: string;
  authToken?: string;
}

const DEFAULT_API_BASE = 'https://api.dragoncorp.com.br/api/v1';
const AUTH_SESSION_KEY = '@dragoncorp/auth-session/v1';

/**
 * Lê o token Sanctum salvo após login. Sessões locais (prefixo "access-") não são
 * tokens do backend e não são enviadas.
 */
export async function getSyncAuthToken(): Promise<string | undefined> {
  try {
    const { default: AsyncStorage } = await import('@react-native-async-storage/async-storage');
    const raw = await AsyncStorage.getItem(AUTH_SESSION_KEY);
    if (!raw) return undefined;
    const session = JSON.parse(raw);
    const token: string | undefined = session?.token || session?.accessToken || undefined;
    return token && !token.startsWith('access-') ? token : undefined;
  } catch {
    return undefined;
  }
}

async function buildHeaders(authToken?: string, json = false): Promise<Record<string, string>> {
  const token = authToken ?? (await getSyncAuthToken());
  return {
    Accept: 'application/json',
    ...(json ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export async function pullLatestDataFromBackend(options?: {
  studentId?: string;
  trainerId?: string;
  baseUrl?: string;
  authToken?: string;
}) {
  if (!options?.studentId && !options?.trainerId) {
    // O backend recusa pull sem filtro (422); evita requisição inútil.
    return { success: false, error: 'Informe studentId ou trainerId para sincronizar.' };
  }
  const base = options?.baseUrl || DEFAULT_API_BASE;
  const params = new URLSearchParams();
  if (options?.studentId) params.append('studentId', options.studentId);
  if (options?.trainerId) params.append('trainerId', options.trainerId);

  try {
    const url = `${base}/sync/pull?${params.toString()}`;
    const res = await fetch(url, { headers: await buildHeaders(options?.authToken) });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ao sincronizar com backend central.`);
    }
    const data = await res.json();
    return {
      success: true,
      data,
    };
  } catch (error: any) {
    return {
      success: false,
      error: error.message || 'Backend central inacessível (modo offline mantido)',
    };
  }
}

export async function pushMobileExecutionsToBackend(
  executedSets: Array<{
    id?: string;
    studentId: string;
    trainerId?: string;
    workoutId?: string;
    workoutName?: string;
    exerciseId: string;
    exerciseName: string;
    executedLoad: number;
    executedReps: number;
    loadUnit?: string;
    effort?: number;
    pain?: { region: string; level: number };
    note?: string;
  }>,
  options?: { baseUrl?: string; authToken?: string }
) {
  const base = options?.baseUrl || DEFAULT_API_BASE;

  try {
    const res = await fetch(`${base}/sync/push`, {
      method: 'POST',
      headers: await buildHeaders(options?.authToken, true),
      body: JSON.stringify({ executedSets }),
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const data = await res.json();
    return { success: true, data };
  } catch (error: any) {
    return {
      success: false,
      error: error.message || 'Falha ao sincronizar execuções com backend',
    };
  }
}

export async function pushFeedbackToBackend(
  feedback: {
    id?: string;
    studentId: string;
    studentName: string;
    trainerId?: string;
    workoutId?: string;
    workoutName: string;
    durationMinutes: number;
    rating: number;
    comment?: string;
    intensity: string;
    hasPain: boolean;
    painRegion?: string;
    painLevel?: number;
  },
  options?: { baseUrl?: string; authToken?: string }
) {
  const base = options?.baseUrl || DEFAULT_API_BASE;

  try {
    const res = await fetch(`${base}/sync/push`, {
      method: 'POST',
      headers: await buildHeaders(options?.authToken, true),
      body: JSON.stringify({ feedbacks: [feedback] }),
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    return { success: true, data: await res.json() };
  } catch (error: any) {
    return {
      success: false,
      error: error.message || 'Falha ao sincronizar feedback com backend',
    };
  }
}

export async function pushMobileWorkoutToBackend(
  payload: {
    studentId: string;
    name: string;
    objective: string;
    validUntil?: string;
    frequencyPerWeek?: number;
    notes?: string;
    status?: string;
    sessions: Array<{
      name: string;
      identifier?: string;
      objective?: string;
      muscleGroups?: string[];
      level?: string;
      estimatedDurationMinutes?: number;
      instructions?: string;
      exercises: Array<any>;
    }>;
  },
  options?: { baseUrl?: string; authToken?: string }
) {
  const base = options?.baseUrl || DEFAULT_API_BASE;

  try {
    const res = await fetch(`${base}/workouts`, {
      method: 'POST',
      headers: await buildHeaders(options?.authToken, true),
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    return { success: true, data: await res.json() };
  } catch (error: any) {
    return {
      success: false,
      error: error.message || 'Falha ao sincronizar treino com backend',
    };
  }
}

export async function pushMobileAssessmentToBackend(
  payload: {
    studentId: string;
    assessmentDate: string;
    type?: string;
    generalInfo?: any;
    anamnesis?: any;
    bodyComposition: any;
    perimeters?: any;
    skinfolds?: any;
    cardio?: any;
    functional?: any;
    postural?: any;
    conclusion?: string;
  },
  options?: { baseUrl?: string; authToken?: string }
) {
  const base = options?.baseUrl || DEFAULT_API_BASE;

  try {
    const res = await fetch(`${base}/assessments`, {
      method: 'POST',
      headers: await buildHeaders(options?.authToken, true),
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    return { success: true, data: await res.json() };
  } catch (error: any) {
    return {
      success: false,
      error: error.message || 'Falha ao sincronizar avaliação com backend',
    };
  }
}


/** Campos públicos da identidade visual do personal, como o backend devolve. */
export interface RemoteTrainerBranding {
  trainerId: string;
  primaryColor: string | null;
  logoUrl: string | null;
  brandName: string | null;
  slogan: string | null;
  motivationalPhrase: string | null;
  updatedAt: string | null;
}

export type RemoteBrandingPayload = Partial<
  Pick<RemoteTrainerBranding, 'primaryColor' | 'logoUrl' | 'brandName' | 'slogan' | 'motivationalPhrase'>
>;

const BRANDING_TIMEOUT_MS = 6000;

async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
  const timer = controller ? setTimeout(() => controller.abort(), BRANDING_TIMEOUT_MS) : undefined;
  try {
    return await fetch(url, { ...init, signal: controller?.signal });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** GET /branding/{trainerId}: personal ou aluno vinculado. Sem token, não chama a rede. */
export async function fetchTrainerBrandingFromBackend(
  trainerId: string,
  options?: { baseUrl?: string; authToken?: string }
): Promise<{ success: true; branding: RemoteTrainerBranding } | { success: false; error: string; status?: number }> {
  const token = options?.authToken ?? (await getSyncAuthToken());
  if (!token) return { success: false, error: 'Sem sessão do backend.' };
  const base = options?.baseUrl || DEFAULT_API_BASE;
  try {
    const res = await fetchWithTimeout(`${base}/branding/${encodeURIComponent(trainerId)}`, {
      headers: await buildHeaders(token),
    });
    if (!res.ok) return { success: false, status: res.status, error: `HTTP ${res.status} ao buscar identidade visual.` };
    const data = await res.json();
    if (!data?.branding) return { success: false, error: 'Resposta de identidade visual inválida.' };
    return { success: true, branding: data.branding as RemoteTrainerBranding };
  } catch (error: any) {
    return { success: false, error: error?.message || 'Backend inacessível.' };
  }
}

/** PUT /branding: só o personal autenticado grava a própria marca. */
export async function pushTrainerBrandingToBackend(
  payload: RemoteBrandingPayload,
  options?: { baseUrl?: string; authToken?: string }
): Promise<{ success: boolean; error?: string; status?: number; skipped?: boolean }> {
  const token = options?.authToken ?? (await getSyncAuthToken());
  if (!token) return { success: false, skipped: true, error: 'Sem sessão do backend.' };
  const base = options?.baseUrl || DEFAULT_API_BASE;
  try {
    const res = await fetchWithTimeout(`${base}/branding`, {
      method: 'PUT',
      headers: await buildHeaders(token, true),
      body: JSON.stringify(payload),
    });
    if (!res.ok) return { success: false, status: res.status, error: `HTTP ${res.status} ao enviar identidade visual.` };
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error?.message || 'Backend inacessível.' };
  }
}

const BRANDING_LOGO_UPLOAD_TIMEOUT_MS = 20000;

/** True para logo que só existe no aparelho (arquivo local ou data URI). */
export function isLocalLogoUri(value: unknown): value is string {
  return typeof value === 'string' && /^(file:|data:image\/|content:|ph:|assets-library:)/i.test(value);
}

function guessLogoMime(uri: string): { type: string; ext: string } {
  const lower = uri.toLowerCase();
  const dataMatch = /^data:(image\/(png|jpe?g|webp))/.exec(lower);
  const kind = dataMatch?.[2] ?? /\.(png|jpe?g|webp)(\?|#|$)/.exec(lower)?.[1] ?? 'jpeg';
  if (kind === 'png') return { type: 'image/png', ext: 'png' };
  if (kind === 'webp') return { type: 'image/webp', ext: 'webp' };
  return { type: 'image/jpeg', ext: 'jpg' };
}

/**
 * POST /branding/logo (multipart): envia a logo local do personal e devolve a URL https pública.
 * Não define Content-Type: o runtime gera o boundary do multipart.
 */
export async function uploadTrainerBrandingLogo(
  localUri: string,
  options?: { baseUrl?: string; authToken?: string }
): Promise<
  | { success: true; logoUrl: string; branding: RemoteTrainerBranding }
  | { success: false; error: string; status?: number; skipped?: boolean }
> {
  const token = options?.authToken ?? (await getSyncAuthToken());
  if (!token) return { success: false, skipped: true, error: 'Sem sessão do backend.' };
  const base = options?.baseUrl || DEFAULT_API_BASE;
  const { type, ext } = guessLogoMime(localUri);
  const form = new FormData();
  form.append('logo', { uri: localUri, name: `logo.${ext}`, type } as any);

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
  const timer = controller ? setTimeout(() => controller.abort(), BRANDING_LOGO_UPLOAD_TIMEOUT_MS) : undefined;
  try {
    const res = await fetch(`${base}/branding/logo`, {
      method: 'POST',
      headers: await buildHeaders(token),
      body: form as any,
      signal: controller?.signal,
    });
    if (!res.ok) return { success: false, status: res.status, error: `HTTP ${res.status} ao enviar logo.` };
    const data = await res.json();
    const logoUrl = data?.branding?.logoUrl;
    if (typeof logoUrl !== 'string' || !/^https:\/\//i.test(logoUrl)) {
      return { success: false, error: 'Resposta de upload de logo sem URL https.' };
    }
    return { success: true, logoUrl, branding: data.branding as RemoteTrainerBranding };
  } catch (error: any) {
    return { success: false, error: error?.message || 'Backend inacessível.' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
