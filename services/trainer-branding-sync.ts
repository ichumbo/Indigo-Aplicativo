/**
 * Sincronização da identidade visual do personal com o backend central.
 *
 * Contrato esperado (Laravel, /api/v1):
 *   GET  /trainers/{trainerId}/branding  -> 200 { data: RemoteBranding } | 404 (sem identidade)
 *   PUT  /trainers/{trainerId}/branding  body RemoteBranding (Bearer do personal) -> 200 { data: RemoteBranding }
 * O aluno lê o branding do personal vinculado (GET); o personal grava (PUT).
 * Sem backend/sem rede: tudo cai no cache local (AsyncStorage) e no padrão DragonCorp.
 *
 * Este módulo não importa nada nativo para poder ser testado em Node.
 */

export const DEFAULT_BRAND_HEX = "#D90000";

export type RemoteBranding = {
  trainerId: string;
  businessName?: string;
  primaryColor: string;
  logoUrl?: string | null;
  tagline?: string;
  updatedAt: string;
};

export type BrandingLike = {
  trainerId: string;
  businessName: string;
  primaryColor: string;
  customLogoUrl?: string | null;
  tagline?: string;
  updatedAt: string;
};

const HEX_RE = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** Valida HEX (#RGB ou #RRGGBB, com ou sem #). */
export function isValidBrandHex(input: string | null | undefined): boolean {
  return typeof input === "string" && HEX_RE.test(input.trim());
}

/** Normaliza para #RRGGBB maiúsculo; retorna null se inválido. */
export function normalizeBrandHex(input: string | null | undefined): string | null {
  if (!isValidBrandHex(input)) return null;
  let hex = input!.trim().replace("#", "").toUpperCase();
  if (hex.length === 3) hex = hex.split("").map((c) => c + c).join("");
  return `#${hex}`;
}

function channel(v: number) {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function luminance(hex: string): number {
  const n = normalizeBrandHex(hex);
  if (!n) return 0;
  const r = parseInt(n.slice(1, 3), 16);
  const g = parseInt(n.slice(3, 5), 16);
  const b = parseInt(n.slice(5, 7), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** Contraste WCAG entre a cor e texto branco. */
export function contrastWithWhite(hex: string): number {
  return 1.05 / (luminance(hex) + 0.05);
}

/**
 * Aviso de contraste: cor clara demais para texto branco (< 3:1, mínimo WCAG para texto grande/botões).
 * Retorna null quando está ok.
 */
export function getContrastWarning(hex: string): string | null {
  const n = normalizeBrandHex(hex);
  if (!n) return "Código HEX inválido. Use o formato #RRGGBB.";
  const ratio = contrastWithWhite(n);
  if (ratio < 3) {
    return `Cor clara demais para texto branco (contraste ${ratio.toFixed(1)}:1). Os botões usarão texto preto.`;
  }
  return null;
}

function time(value?: string | null) {
  const t = value ? Date.parse(value) : NaN;
  return Number.isFinite(t) ? t : 0;
}

/**
 * Junta cache local e resposta remota.
 * - Sem remoto (offline/404/erro): mantém o cache (ou null -> padrão).
 * - Remoto com HEX inválido: ignorado.
 * - Remoto mais novo ou igual ao cache: vence (o aluno sempre segue o personal).
 * - Cache mais novo (edição local ainda não enviada): mantém o cache.
 */
export function mergeBranding<T extends BrandingLike>(
  cache: T | null,
  remote: RemoteBranding | null,
  fallback: T
): { branding: T; source: "remote" | "cache" | "default" } {
  const base = cache ?? fallback;
  const remoteHex = remote ? normalizeBrandHex(remote.primaryColor) : null;
  if (!remote || !remoteHex) {
    return { branding: base, source: cache ? "cache" : "default" };
  }
  if (cache && time(cache.updatedAt) > time(remote.updatedAt)) {
    return { branding: cache, source: "cache" };
  }
  const logo = remote.logoUrl && /^https?:\/\//i.test(remote.logoUrl) ? remote.logoUrl : null;
  return {
    branding: {
      ...base,
      trainerId: remote.trainerId || base.trainerId,
      businessName: remote.businessName?.trim() || base.businessName,
      primaryColor: remoteHex,
      customLogoUrl: logo,
      tagline: remote.tagline ?? base.tagline,
      updatedAt: remote.updatedAt || base.updatedAt,
    },
    source: "remote",
  };
}

/** Converte o branding local para o payload do PUT (só envia logo se for URL pública). */
export function toRemotePayload(b: BrandingLike): RemoteBranding {
  const logo = b.customLogoUrl && /^https?:\/\//i.test(b.customLogoUrl) ? b.customLogoUrl : null;
  return {
    trainerId: b.trainerId,
    businessName: b.businessName,
    primaryColor: normalizeBrandHex(b.primaryColor) ?? DEFAULT_BRAND_HEX,
    logoUrl: logo,
    tagline: b.tagline,
    updatedAt: b.updatedAt,
  };
}

declare const process: { env: Record<string, string | undefined> };

export function getBrandingApiBase(): string {
  const env = typeof process !== "undefined" ? process.env.EXPO_PUBLIC_API_URL : undefined;
  return (env || "https://api.dragoncorp.com.br/api/v1").replace(/\/$/, "");
}

async function request(url: string, init: RequestInit, timeoutMs = 5000): Promise<Response | null> {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    return await fetch(url, { ...init, signal: controller?.signal });
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** GET do branding do personal. null = offline, 404, erro ou payload inválido. */
export async function fetchRemoteBranding(
  trainerId: string,
  opts: { accessToken?: string; baseUrl?: string } = {}
): Promise<RemoteBranding | null> {
  if (!trainerId) return null;
  const res = await request(`${opts.baseUrl || getBrandingApiBase()}/trainers/${encodeURIComponent(trainerId)}/branding`, {
    method: "GET",
    headers: {
      Accept: "application/json",
      ...(opts.accessToken ? { Authorization: `Bearer ${opts.accessToken}` } : {}),
    },
  });
  if (!res || !res.ok) return null;
  try {
    const json = await res.json();
    const data = (json && (json.data ?? json)) as RemoteBranding;
    if (!data || !isValidBrandHex(data.primaryColor)) return null;
    return { ...data, trainerId: data.trainerId || trainerId };
  } catch {
    return null;
  }
}

/** PUT do branding do personal. Retorna true se o backend aceitou. */
export async function pushRemoteBranding(
  payload: RemoteBranding,
  opts: { accessToken?: string; baseUrl?: string } = {}
): Promise<boolean> {
  if (!payload.trainerId || !opts.accessToken) return false;
  const res = await request(`${opts.baseUrl || getBrandingApiBase()}/trainers/${encodeURIComponent(payload.trainerId)}/branding`, {
    method: "PUT",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: `Bearer ${opts.accessToken}`,
    },
    body: JSON.stringify(payload),
  });
  return Boolean(res && res.ok);
}
