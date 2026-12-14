import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  BrandTokens,
  generateBrandTokens,
  isValidHex,
  normalizeHex,
} from "./color-contrast-utils";
import { resetBrandPrimary, setBrandPrimary } from "./theme-store";
import {
  fetchTrainerBrandingFromBackend,
  pushTrainerBrandingToBackend,
  type RemoteBrandingPayload,
  type RemoteTrainerBranding,
  isLocalLogoUri,
  uploadTrainerBrandingLogo,
} from "./api-sync-service";

export type ColorPreset = {
  id: string;
  name: string;
  hex: string;
  accentHex: string;
};

export const BRANDING_COLOR_PRESETS: ColorPreset[] = [
  { id: "crimson", name: "Vermelho Dragon", hex: "#D90000", accentHex: "#FF4444" },
  { id: "electric-blue", name: "Azul Elétrico", hex: "#2563EB", accentHex: "#60A5FA" },
  { id: "emerald", name: "Verde Esmeralda", hex: "#10B981", accentHex: "#34D399" },
  { id: "amber", name: "Ouro / Âmbar", hex: "#F59E0B", accentHex: "#FBBF24" },
  { id: "purple", name: "Roxo Cyber", hex: "#8B5CF6", accentHex: "#A78BFA" },
  { id: "cyan", name: "Ciano Neon", hex: "#06B6D4", accentHex: "#38BDF8" },
  { id: "pink", name: "Rosa Intenso", hex: "#EC4899", accentHex: "#F472B6" },
  { id: "orange", name: "Laranja Sunset", hex: "#F97316", accentHex: "#FB923C" },
];

export type LogoPreset = {
  id: string;
  name: string;
  uri?: string;
  presetKey?: "logo-principal" | "logotipo-principal" | "logo-white";
};

export const BRANDING_LOGO_PRESETS: LogoPreset[] = [
  { id: "default", name: "DragonCorp Principal", presetKey: "logotipo-principal" },
  { id: "white", name: "DragonCorp White", presetKey: "logo-white" },
  { id: "symbol", name: "DragonCorp Símbolo", presetKey: "logo-principal" },
];

export type TrainerBranding = {
  trainerId: string;
  displayName: string;
  professionalId: string; // CREF
  email: string;
  phone?: string;
  avatarUrl?: string;
  businessName: string;
  primaryColor: string;
  logoPresetId: string;
  customLogoUrl?: string | null;
  tagline?: string;
  /** frase do dia para os alunos; vazio = frases do app */
  motivationalQuote?: string;
  themeVersion: number;
  isCustomBrandingEnabled: boolean;
  tokens: BrandTokens;
  updatedAt: string;
};

const BRANDING_STORAGE_KEY_PREFIX = "@dragoncorp/trainer_branding_v1:";
const BRANDING_PENDING_SYNC_KEY = "@dragoncorp/trainer_branding_pending_sync_v1";
/** Mesma chave de sessão do auth-store (lida direto para evitar import circular). */
const SESSION_STORAGE_KEY_FOR_SYNC = "@dragoncorp/auth-session/v1";

export const DEFAULT_TRAINER_BRANDING: TrainerBranding = {
  trainerId: "trainer",
  displayName: "Personal DragonCorp",
  professionalId: "CREF 123456-G/SP",
  email: "treinador@dragoncorp.app",
  phone: "(11) 98765-4321",
  avatarUrl: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=500&auto=format&fit=crop&q=80",
  businessName: "DragonCorp",
  primaryColor: "#D90000",
  logoPresetId: "default",
  customLogoUrl: null,
  tagline: "Alta Performance & Consultoria",
  themeVersion: 1,
  isCustomBrandingEnabled: false,
  tokens: generateBrandTokens("#D90000"),
  updatedAt: new Date().toISOString(),
};

type BrandingListener = (branding: TrainerBranding) => void;
const brandingListeners = new Map<string, Set<BrandingListener>>();

async function readLocalTrainerBranding(trainerId = "trainer"): Promise<TrainerBranding> {
  const effectiveId = trainerId || "trainer";
  try {
    let raw = await AsyncStorage.getItem(`${BRANDING_STORAGE_KEY_PREFIX}${effectiveId}`);
    if (!raw && (effectiveId === "trainer" || effectiveId === "trainer-main")) {
      const altId = effectiveId === "trainer" ? "trainer-main" : "trainer";
      raw = await AsyncStorage.getItem(`${BRANDING_STORAGE_KEY_PREFIX}${altId}`);
    }
    if (!raw) return { ...DEFAULT_TRAINER_BRANDING, trainerId: effectiveId };
    const parsed = JSON.parse(raw) as Partial<TrainerBranding>;
    const primaryColor = isValidHex(parsed.primaryColor || "")
      ? normalizeHex(parsed.primaryColor!)
      : DEFAULT_TRAINER_BRANDING.primaryColor;

    return {
      ...DEFAULT_TRAINER_BRANDING,
      ...parsed,
      trainerId: effectiveId,
      primaryColor,
      tokens: generateBrandTokens(primaryColor),
    };
  } catch {
    return { ...DEFAULT_TRAINER_BRANDING, trainerId: effectiveId };
  }
}

/**
 * Lê a marca do personal. Fonte de verdade: servidor (quando há sessão do backend);
 * o AsyncStorage funciona como cache offline. Usado pelo próprio personal e pelo aluno.
 */
export async function getTrainerBranding(trainerId = "trainer"): Promise<TrainerBranding> {
  const local = await readLocalTrainerBranding(trainerId);
  try {
    return (await refreshTrainerBrandingFromServer(trainerId || "trainer", local)) ?? local;
  } catch {
    return local;
  }
}

function isHttpsUrl(value: unknown): value is string {
  return typeof value === "string" && /^https:\/\//i.test(value) && value.length <= 2048;
}

function toRemotePayload(branding: TrainerBranding): RemoteBrandingPayload {
  const payload: RemoteBrandingPayload = {
    primaryColor: branding.primaryColor,
    brandName: (branding.businessName || "").slice(0, 80) || null,
    slogan: (branding.tagline || "").slice(0, 120) || null,
    motivationalPhrase: (branding.motivationalQuote || "").slice(0, 200) || null,
  };
  // O PUT só aceita https; logo local sobe antes via POST /branding/logo. Se não subiu, não apaga o remoto.
  if (isHttpsUrl(branding.customLogoUrl)) payload.logoUrl = branding.customLogoUrl;
  else if (!branding.customLogoUrl) payload.logoUrl = null;
  return payload;
}

const lastRemoteFetch = new Map<string, number>();
const REMOTE_FETCH_MIN_INTERVAL_MS = 30_000;

/**
 * Busca a marca no servidor e grava no cache local se for mais nova.
 * Retorna null quando não há sessão/rede (o chamador usa o cache).
 */
export async function refreshTrainerBrandingFromServer(
  trainerId: string,
  localBranding?: TrainerBranding,
  options?: { force?: boolean }
): Promise<TrainerBranding | null> {
  const now = Date.now();
  const last = lastRemoteFetch.get(trainerId) ?? 0;
  if (!options?.force && now - last < REMOTE_FETCH_MIN_INTERVAL_MS) return null;
  lastRemoteFetch.set(trainerId, now);

  // Alterações locais ainda não enviadas vencem o servidor (evita sobrescrever a edição offline do personal).
  await retryPendingTrainerBrandingSync();
  const pending = await readPendingSync();
  if (pending.includes(trainerId)) return null;

  const result = await fetchTrainerBrandingFromBackend(trainerId);
  if (!result.success) return null;
  const remote = result.branding;
  if (!remote.updatedAt) return null; // personal ainda não publicou marca

  const local = localBranding ?? (await readLocalTrainerBranding(trainerId));
  if (local.updatedAt && Date.parse(local.updatedAt) > Date.parse(remote.updatedAt) && local.isCustomBrandingEnabled) {
    return null;
  }

  const merged = mergeRemoteBranding(local, remote, trainerId);
  await AsyncStorage.setItem(`${BRANDING_STORAGE_KEY_PREFIX}${trainerId}`, JSON.stringify(merged));
  notifyBrandingListeners(trainerId, merged);
  return merged;
}

function mergeRemoteBranding(local: TrainerBranding, remote: RemoteTrainerBranding, trainerId: string): TrainerBranding {
  const primaryColor = remote.primaryColor && isValidHex(remote.primaryColor)
    ? normalizeHex(remote.primaryColor)
    : local.primaryColor;
  const businessName = remote.brandName || DEFAULT_TRAINER_BRANDING.businessName;
  return {
    ...local,
    trainerId,
    primaryColor,
    businessName,
    tagline: remote.slogan ?? "",
    motivationalQuote: remote.motivationalPhrase ?? "",
    customLogoUrl: remote.logoUrl ?? (isHttpsUrl(local.customLogoUrl) ? null : local.customLogoUrl ?? null),
    isCustomBrandingEnabled:
      primaryColor !== DEFAULT_TRAINER_BRANDING.primaryColor ||
      Boolean(remote.logoUrl) ||
      businessName !== DEFAULT_TRAINER_BRANDING.businessName,
    tokens: generateBrandTokens(primaryColor),
    updatedAt: remote.updatedAt || local.updatedAt,
  };
}

async function readPendingSync(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(BRANDING_PENDING_SYNC_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((v) => typeof v === "string") : [];
  } catch {
    return [];
  }
}

async function writePendingSync(ids: string[]): Promise<void> {
  try {
    await AsyncStorage.setItem(BRANDING_PENDING_SYNC_KEY, JSON.stringify(Array.from(new Set(ids))));
  } catch (error) {
    console.warn("[branding] falha ao registrar sync pendente", error);
  }
}

async function readSessionUser(): Promise<{ id?: string; role?: string } | null> {
  try {
    const raw = await AsyncStorage.getItem(SESSION_STORAGE_KEY_FOR_SYNC);
    const session = raw ? JSON.parse(raw) : null;
    return session?.user ?? null;
  } catch {
    return null;
  }
}

/** Troca a logo local pela URL https publicada, só se o personal não trocou a logo nesse meio-tempo. */
async function persistUploadedLogo(branding: TrainerBranding, localUri: string, logoUrl: string): Promise<TrainerBranding> {
  const ids = [branding.trainerId];
  if (branding.trainerId === "trainer" || branding.trainerId === "trainer-main") {
    ids.push(branding.trainerId === "trainer" ? "trainer-main" : "trainer");
  }
  let result: TrainerBranding = { ...branding, customLogoUrl: logoUrl };
  for (const id of ids) {
    const current = await readLocalTrainerBranding(id);
    if (current.customLogoUrl !== localUri) continue;
    const next = { ...current, customLogoUrl: logoUrl };
    await AsyncStorage.setItem(`${BRANDING_STORAGE_KEY_PREFIX}${id}`, JSON.stringify(next));
    notifyBrandingListeners(id, next);
    if (id === branding.trainerId) result = next;
  }
  return result;
}

/**
 * Logo local (arquivo/data URI) sobe via multipart antes do PUT. Só o personal logado envia.
 * Retorna a marca com a URL https, ou `pending: true` se precisa nova tentativa.
 */
async function uploadLocalLogoIfNeeded(branding: TrainerBranding): Promise<{ branding: TrainerBranding; pending: boolean }> {
  const localUri = branding.customLogoUrl;
  if (!isLocalLogoUri(localUri)) return { branding, pending: false };
  const sessionUser = await readSessionUser();
  if (sessionUser?.role !== "TRAINER") return { branding, pending: false };

  const result = await uploadTrainerBrandingLogo(localUri);
  if (result.success === true) {
    return { branding: await persistUploadedLogo(branding, localUri, result.logoUrl), pending: false };
  }
  if (result.success !== false) return { branding, pending: true };
  if (result.status === 403 || result.status === 422) {
    console.warn("[branding] servidor recusou a logo:", result.error);
    return { branding, pending: false };
  }
  if (!result.skipped) console.warn("[branding] envio da logo adiado:", result.error);
  return { branding, pending: true };
}

/** Envia a marca ao servidor; em falha marca como pendente para nova tentativa. Nunca lança. */
async function pushBrandingSafely(branding: TrainerBranding): Promise<boolean> {
  let ok = false;
  let logoPending = false;
  try {
    const uploaded = await uploadLocalLogoIfNeeded(branding);
    logoPending = uploaded.pending;
    const result = await pushTrainerBrandingToBackend(toRemotePayload(uploaded.branding));
    ok = result.success;
    // 403/422 não melhoram com retry (ex.: aluno, dado inválido): não fica pendente.
    if (!ok && (result.status === 403 || result.status === 422)) {
      console.warn("[branding] servidor recusou a identidade visual:", result.error);
      const pending = await readPendingSync();
      await writePendingSync(pending.filter((id) => id !== branding.trainerId));
      return false;
    }
    if (!ok && !result.skipped && result.error) console.warn("[branding] envio adiado:", result.error);
  } catch (error) {
    console.warn("[branding] envio adiado:", error);
  }
  const done = ok && !logoPending;
  const pending = await readPendingSync();
  await writePendingSync(done ? pending.filter((id) => id !== branding.trainerId) : [...pending, branding.trainerId]);
  return done;
}

/** Reenvia marcas salvas offline. Seguro chamar a qualquer momento. */
export async function retryPendingTrainerBrandingSync(): Promise<void> {
  const pending = await readPendingSync();
  if (!pending.length) return;
  // Só reenvia a marca do personal logado: num aparelho compartilhado, nunca envia a marca de A com o token de B.
  let sessionUserId: string | undefined;
  let sessionRole: string | undefined;
  try {
    const raw = await AsyncStorage.getItem(SESSION_STORAGE_KEY_FOR_SYNC);
    const session = raw ? JSON.parse(raw) : null;
    sessionUserId = session?.user?.id;
    sessionRole = session?.user?.role;
  } catch {
    return;
  }
  if (!sessionUserId || sessionRole !== "TRAINER") return;
  for (const id of pending.filter((pendingId) => pendingId === sessionUserId)) {
    const local = await readLocalTrainerBranding(id);
    await pushBrandingSafely(local);
  }
}

export async function saveTrainerBranding(
  updates: Partial<TrainerBranding>,
  trainerId = "trainer"
): Promise<TrainerBranding> {
  const effectiveId = trainerId || "trainer";
  const current = await readLocalTrainerBranding(effectiveId);
  const primaryColor = updates.primaryColor && isValidHex(updates.primaryColor)
    ? normalizeHex(updates.primaryColor)
    : current.primaryColor;

  const isCustomBrandingEnabled =
    primaryColor !== DEFAULT_TRAINER_BRANDING.primaryColor ||
    Boolean(updates.customLogoUrl) ||
    (updates.businessName !== undefined && updates.businessName !== "DragonCorp");

  const next: TrainerBranding = {
    ...current,
    ...updates,
    trainerId: effectiveId,
    primaryColor,
    isCustomBrandingEnabled,
    themeVersion: (current.themeVersion || 1) + 1,
    tokens: generateBrandTokens(primaryColor),
    updatedAt: new Date().toISOString(),
  };

  await AsyncStorage.setItem(
    `${BRANDING_STORAGE_KEY_PREFIX}${effectiveId}`,
    JSON.stringify(next)
  );

  // Sincroniza em tempo real com a fonte única de verdade do tema
  await setBrandPrimary(next.primaryColor, { persist: true });

  notifyBrandingListeners(effectiveId, next);

  if (effectiveId === "trainer" || effectiveId === "trainer-main") {
    const altId = effectiveId === "trainer" ? "trainer-main" : "trainer";
    await AsyncStorage.setItem(
      `${BRANDING_STORAGE_KEY_PREFIX}${altId}`,
      JSON.stringify({ ...next, trainerId: altId })
    );
    notifyBrandingListeners(altId, next);
  }

  // Publica no servidor para os alunos; falha de rede não desfaz o salvamento local.
  await pushBrandingSafely(next);

  return next;
}

export async function resetTrainerBranding(trainerId = "trainer"): Promise<TrainerBranding> {
  const effectiveId = trainerId || "trainer";
  const resetData: TrainerBranding = {
    ...DEFAULT_TRAINER_BRANDING,
    trainerId: effectiveId,
    themeVersion: 1,
    isCustomBrandingEnabled: false,
    tokens: generateBrandTokens(DEFAULT_TRAINER_BRANDING.primaryColor),
    updatedAt: new Date().toISOString(),
  };

  await AsyncStorage.setItem(
    `${BRANDING_STORAGE_KEY_PREFIX}${effectiveId}`,
    JSON.stringify(resetData)
  );

  // Restaura cor padrão oficial da DragonCorp no tema
  await resetBrandPrimary({ persist: true });

  notifyBrandingListeners(effectiveId, resetData);

  if (effectiveId === "trainer" || effectiveId === "trainer-main") {
    const altId = effectiveId === "trainer" ? "trainer-main" : "trainer";
    await AsyncStorage.setItem(
      `${BRANDING_STORAGE_KEY_PREFIX}${altId}`,
      JSON.stringify({ ...resetData, trainerId: altId })
    );
    notifyBrandingListeners(altId, resetData);
  }

  await pushBrandingSafely(resetData);

  return resetData;
}

export function subscribeTrainerBranding(
  trainerId: string,
  listener: BrandingListener
): () => void {
  if (!brandingListeners.has(trainerId)) {
    brandingListeners.set(trainerId, new Set());
  }
  const set = brandingListeners.get(trainerId)!;
  set.add(listener);

  return () => {
    set.delete(listener);
    if (set.size === 0) {
      brandingListeners.delete(trainerId);
    }
  };
}

function notifyBrandingListeners(trainerId: string, branding: TrainerBranding) {
  const set = brandingListeners.get(trainerId);
  if (set) {
    set.forEach((fn) => {
      try {
        fn(branding);
      } catch {
        // ignora erro em listener individual
      }
    });
  }
}
