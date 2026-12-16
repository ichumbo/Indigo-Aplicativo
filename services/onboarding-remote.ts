import type { OnboardingState, RemoteSync } from "@/onboarding-engine";
import { getBrandingApiBase, isServerAuthToken } from "@/services/trainer-branding-sync";

/**
 * Sincroniza o progresso dos tutoriais com o backend (GET/PUT /onboarding/progress).
 * Só com sessão de servidor; conta local/offline fica só no aparelho. Falhas resolvem null.
 */
export function createMobileOnboardingRemote(getToken: () => string | null, timeoutMs = 6000): RemoteSync {
  const call = async (method: "GET" | "PUT", body?: unknown): Promise<OnboardingState | null> => {
    const token = getToken();
    if (!isServerAuthToken(token)) return null;
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const res = await fetch(`${getBrandingApiBase()}/onboarding/progress`, {
        method,
        signal: controller?.signal,
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (!res.ok) return null;
      const json = await res.json();
      return json?.state && typeof json.state === "object" ? (json.state as OnboardingState) : null;
    } catch {
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  };
  return {
    pull: () => call("GET"),
    push: async (state) => {
      await call("PUT", { state });
    },
  };
}
