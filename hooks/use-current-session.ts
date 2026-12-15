import { useCallback, useEffect, useState } from "react";
import { UserSession, getCurrentSession, subscribeSessionStorage } from "@/services/auth-store";
import { getTrainerBranding, syncTrainerBrandingFromRemote } from "@/services/trainer-branding-store";
import { resetBrandPrimary, setBrandPrimary } from "@/services/theme-store";

// Cache em memória para evitar tela branca e flashes ao trocar de abas
let inMemorySession: UserSession | null = null;
let sessionInitialized = false;
let pendingFetchPromise: Promise<UserSession | null> | null = null;
const listeners = new Set<(s: UserSession | null) => void>();

let storageSubscribed = false;
function ensureStorageSubscription() {
  if (storageSubscribed) return;
  storageSubscribed = true;
  subscribeSessionStorage((next) => {
    const prevKey = inMemorySession ? `${inMemorySession.user.id}:${inMemorySession.user.role}` : "";
    const nextKey = next ? `${next.user.id}:${next.user.role}` : "";
    inMemorySession = next;
    sessionInitialized = true;
    if (prevKey !== nextKey) notifySessionChanged(next);
    else listeners.forEach((l) => { try { l(next); } catch { /* desmontado */ } });
  });
}

export function notifySessionChanged(newSession: UserSession | null) {
  inMemorySession = newSession;
  sessionInitialized = true;

  // Sincroniza a identidade visual da consultoria para a sessão ativa
  if (newSession?.user) {
    const user = newSession.user;
    if (user.role === "TRAINER") {
      void getTrainerBranding(user.id).then((branding) => {
        void setBrandPrimary(branding.primaryColor, { persist: true });
      }).catch(() => {
        void resetBrandPrimary({ persist: true });
      });
    } else if (user.role === "STUDENT") {
      const trainerId = user.trainerId || "trainer";
      // 1) aplica o cache na hora (offline-first); 2) busca o branding do personal no backend
      void getTrainerBranding(trainerId).then((branding) => {
        void setBrandPrimary(branding.primaryColor, { persist: true });
      }).catch(() => {
        void resetBrandPrimary({ persist: true });
      });
      void syncTrainerBrandingFromRemote(trainerId, { accessToken: newSession.accessToken })
        .then((branding) => {
          if (inMemorySession?.user.id === user.id) {
            void setBrandPrimary(branding.primaryColor, { persist: true });
          }
        })
        .catch(() => undefined);
    } else {
      void resetBrandPrimary({ persist: true });
    }
  } else {
    // Ao deslogar, reverte imediatamente para a marca oficial DragonCorp
    void resetBrandPrimary({ persist: true });
  }

  listeners.forEach((listener) => {
    try {
      listener(newSession);
    } catch {
      // Ignora erro de componente desmontado
    }
  });
}

export function useCurrentSession() {
  ensureStorageSubscription();
  const [session, setSession] = useState<UserSession | null>(inMemorySession);
  const [loadingSession, setLoadingSession] = useState(!sessionInitialized);

  const refreshSession = useCallback(async () => {
    if (!sessionInitialized) {
      setLoadingSession(true);
    }
    try {
      if (!pendingFetchPromise) {
        pendingFetchPromise = getCurrentSession().finally(() => {
          pendingFetchPromise = null;
        });
      }
      const nextSession = await pendingFetchPromise;
      notifySessionChanged(nextSession);
      return nextSession;
    } finally {
      setLoadingSession(false);
    }
  }, []);

  useEffect(() => {
    const handleUpdate = (updated: UserSession | null) => {
      setSession(updated);
      setLoadingSession(false);
    };
    listeners.add(handleUpdate);

    if (!sessionInitialized) {
      void refreshSession();
    } else {
      setSession(inMemorySession);
      setLoadingSession(false);
    }

    return () => {
      listeners.delete(handleUpdate);
    };
  }, [refreshSession]);

  return {
    session,
    loadingSession,
    refreshSession,
  };
}
