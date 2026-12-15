import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  BrandTokens,
  generateBrandTokens,
  isValidHex,
  normalizeHex,
} from "./color-contrast-utils";
import { resetBrandPrimary, setBrandPrimary } from "./theme-store";
import {
  fetchRemoteBranding,
  mergeBranding,
  pushBrandingWithLogo,
} from "./trainer-branding-sync";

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
  themeVersion: number;
  isCustomBrandingEnabled: boolean;
  tokens: BrandTokens;
  updatedAt: string;
};

const BRANDING_STORAGE_KEY_PREFIX = "@dragoncorp/trainer_branding_v1:";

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

export async function getTrainerBranding(trainerId = "trainer"): Promise<TrainerBranding> {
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

export async function saveTrainerBranding(
  updates: Partial<TrainerBranding>,
  trainerId = "trainer",
  options: { accessToken?: string } = {}
): Promise<TrainerBranding> {
  const effectiveId = trainerId || "trainer";
  const current = await getTrainerBranding(effectiveId);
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

  // Envia ao backend para chegar no celular dos alunos (sem bloquear o salvar local)
  if (options.accessToken) {
    void pushBrandingWithLogo(next, { accessToken: options.accessToken }).then(async (remote) => {
      // Troca a logo local pela URL pública devolvida pelo servidor (vale em outros aparelhos)
      if (remote?.logoUrl && remote.logoUrl !== next.customLogoUrl && /^https:\/\//i.test(remote.logoUrl)) {
        const synced = { ...next, customLogoUrl: remote.logoUrl };
        await AsyncStorage.setItem(`${BRANDING_STORAGE_KEY_PREFIX}${effectiveId}`, JSON.stringify(synced));
        notifyBrandingListeners(effectiveId, synced);
      }
    }).catch((error) => console.warn("[branding] sync falhou:", error));
  }

  return next;
}

export async function resetTrainerBranding(
  trainerId = "trainer",
  options: { accessToken?: string } = {}
): Promise<TrainerBranding> {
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

  if (options.accessToken) {
    void pushBrandingWithLogo(resetData, { accessToken: options.accessToken })
      .catch((error) => console.warn("[branding] sync falhou:", error));
  }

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

/**
 * Busca no backend o branding do personal e grava no cache local.
 * Offline/sem endpoint: retorna o cache (ou o padrão) sem erro.
 */
export async function syncTrainerBrandingFromRemote(
  trainerId: string,
  options: { accessToken?: string } = {}
): Promise<TrainerBranding> {
  const effectiveId = trainerId || "trainer";
  let cache: TrainerBranding | null = null;
  try {
    const raw = await AsyncStorage.getItem(`${BRANDING_STORAGE_KEY_PREFIX}${effectiveId}`);
    cache = raw ? await getTrainerBranding(effectiveId) : null;
  } catch {
    cache = null;
  }
  const remote = await fetchRemoteBranding(effectiveId, options);
  const fallback = { ...DEFAULT_TRAINER_BRANDING, trainerId: effectiveId };
  const { branding, source } = mergeBranding<TrainerBranding>(cache, remote, fallback);
  if (source !== "remote") return cache ?? fallback;

  const next: TrainerBranding = {
    ...branding,
    isCustomBrandingEnabled: branding.primaryColor !== DEFAULT_TRAINER_BRANDING.primaryColor || Boolean(branding.customLogoUrl),
    tokens: generateBrandTokens(branding.primaryColor),
  };
  try {
    await AsyncStorage.setItem(`${BRANDING_STORAGE_KEY_PREFIX}${effectiveId}`, JSON.stringify(next));
  } catch {
    // cache é best-effort
  }
  notifyBrandingListeners(effectiveId, next);
  return next;
}
