/**
 * Sincronização da identidade visual do personal com o backend central.
 *
 * Contrato real (Laravel web/backend, /api/v1, auth:sanctum):
 *   GET  /branding/{trainerId} -> 200 { branding: RemoteBranding } (personal dono ou aluno com vínculo ACTIVE; senão 403)
 *   PUT  /branding             body { primaryColor, logoUrl(https|null), brandName, slogan, motivationalPhrase } -> 200 { branding }
 *   POST /branding/logo        multipart "logo" (png/jpg/webp, <=2MB, <=2048px) -> 200 { branding } (logoUrl pública)
 * Só chama o backend com token de servidor (Sanctum). Sessão local do app usa token "access-..." e não sincroniza.
 * Sem backend/sem rede: tudo cai no cache local (AsyncStorage) e no padrão DragonCorp.
 *
 * Este módulo não importa nada nativo para poder ser testado em Node.
 */

export const DEFAULT_BRAND_HEX = "#D90000";

/** Shape de `branding` retornado pelo BrandingController. */
export type RemoteBranding = {
  trainerId: string;
  primaryColor: string | null;
  logoUrl?: string | null;
  brandName?: string | null;
  slogan?: string | null;
  motivationalPhrase?: string | null;
  updatedAt: string | null;
};

/** Body do PUT /branding (logoUrl ausente = não altera a logo no servidor). */
export type RemoteBrandingPayload = {
  primaryColor: string;
  logoUrl?: string | null;
  brandName?: string | null;
  slogan?: string | null;
};

/** Token emitido pelo backend; sessões locais do app usam o prefixo "access-". */
export function isServerAuthToken(token: string | null | undefined): token is string {
  return typeof token === "string" && token.length > 0 && !token.startsWith("access-");
}

/** Logo que só existe no aparelho (precisa de upload antes de valer para alunos). */
export function isLocalLogoUri(uri: string | null | undefined): uri is string {
  return typeof uri === "string" && /^(file|content|ph|assets-library):/i.test(uri);
}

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
      businessName: remote.brandName?.trim() || base.businessName,
      primaryColor: remoteHex,
      customLogoUrl: logo,
      tagline: remote.slogan ?? base.tagline,
      updatedAt: remote.updatedAt || base.updatedAt,
    },
    source: "remote",
  };
}

/**
 * Converte o branding local para o body do PUT /branding.
 * Logo https -> envia; null -> limpa; logo local/http -> omitida (upload via POST /branding/logo).
 */
export function toRemotePayload(b: BrandingLike): RemoteBrandingPayload {
  const payload: RemoteBrandingPayload = {
    primaryColor: normalizeBrandHex(b.primaryColor) ?? DEFAULT_BRAND_HEX,
    brandName: b.businessName?.trim() ? b.businessName.trim().slice(0, 80) : null,
    slogan: b.tagline?.trim() ? b.tagline.trim().slice(0, 120) : null,
  };
  if (!b.customLogoUrl) payload.logoUrl = null;
  else if (/^https:\/\//i.test(b.customLogoUrl)) payload.logoUrl = b.customLogoUrl;
  return payload;
}

declare const process: { env: Record<string, string | undefined> };

/** Mesma base dos outros serviços (subscription-service): EXPO_PUBLIC_API_URL ou produção. */
export function getBrandingApiBase(): string {
  const env = typeof process !== "undefined" ? process.env.EXPO_PUBLIC_API_URL : undefined;
  return (env || "https://api.dragoncorp.com.br/api/v1").replace(/\/$/, "");
}

type RemoteOpts = { accessToken?: string; baseUrl?: string };

async function request(url: string, init: RequestInit, timeoutMs = 8000): Promise<Response | null> {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    return await fetch(url, { ...init, signal: controller?.signal });
  } catch (error) {
    console.warn("[branding] falha de rede:", init.method, url, error instanceof Error ? error.message : error);
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function readBranding(res: Response | null, label: string): Promise<RemoteBranding | null> {
  if (!res) return null;
  if (!res.ok) {
    if (res.status !== 404) console.warn(`[branding] ${label} HTTP ${res.status}`);
    return null;
  }
  try {
    const json = await res.json();
    const data = json?.branding as RemoteBranding | undefined;
    return data && typeof data === "object" ? data : null;
  } catch (error) {
    console.warn(`[branding] ${label} resposta inválida:`, error instanceof Error ? error.message : error);
    return null;
  }
}

/** GET /branding/{trainerId}. null = sem sessão de servidor, offline, 403/404, erro ou sem cor definida. */
export async function fetchRemoteBranding(trainerId: string, opts: RemoteOpts = {}): Promise<RemoteBranding | null> {
  if (!trainerId || !isServerAuthToken(opts.accessToken)) return null;
  const res = await request(`${opts.baseUrl || getBrandingApiBase()}/branding/${encodeURIComponent(trainerId)}`, {
    method: "GET",
    headers: { Accept: "application/json", Authorization: `Bearer ${opts.accessToken}` },
  });
  const data = await readBranding(res, "GET");
  if (!data || !isValidBrandHex(data.primaryColor)) return null;
  return { ...data, trainerId: data.trainerId || trainerId };
}

/** PUT /branding (personal autenticado). Retorna o branding salvo ou null. */
export async function pushRemoteBranding(payload: RemoteBrandingPayload, opts: RemoteOpts = {}): Promise<RemoteBranding | null> {
  if (!isServerAuthToken(opts.accessToken)) return null;
  const res = await request(`${opts.baseUrl || getBrandingApiBase()}/branding`, {
    method: "PUT",
    headers: { Accept: "application/json", "Content-Type": "application/json", Authorization: `Bearer ${opts.accessToken}` },
    body: JSON.stringify(payload),
  });
  return readBranding(res, "PUT");
}

/** POST /branding/logo com arquivo local (RN FormData {uri,name,type}). Retorna branding com logoUrl pública. */
export async function uploadRemoteLogo(localUri: string, opts: RemoteOpts = {}): Promise<RemoteBranding | null> {
  if (!isServerAuthToken(opts.accessToken) || !isLocalLogoUri(localUri)) return null;
  const ext = (localUri.split("?")[0].match(/\.(png|jpe?g|webp)$/i)?.[1] || "jpg").toLowerCase();
  const type = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
  const form = new FormData();
  form.append("logo", { uri: localUri, name: `logo.${ext}`, type } as unknown as Blob);
  const res = await request(`${opts.baseUrl || getBrandingApiBase()}/branding/logo`, {
    method: "POST",
    headers: { Accept: "application/json", Authorization: `Bearer ${opts.accessToken}` },
    body: form,
  }, 20000);
  return readBranding(res, "POST logo");
}

/**
 * Envia o branding do personal: sobe a logo local (se houver) e grava cor/nome/slogan.
 * Retorna o branding final do servidor (com logoUrl pública) ou null se nada foi aceito.
 */
export async function pushBrandingWithLogo(b: BrandingLike, opts: RemoteOpts = {}): Promise<RemoteBranding | null> {
  if (!isServerAuthToken(opts.accessToken)) return null;
  if (isLocalLogoUri(b.customLogoUrl)) {
    const uploaded = await uploadRemoteLogo(b.customLogoUrl, opts);
    if (!uploaded) console.warn("[branding] upload da logo falhou; cor/nome seguem sem a logo.");
  }
  return pushRemoteBranding(toRemotePayload(b), opts);
}
