import { router, usePathname } from "expo-router";
import { useEffect, useRef } from "react";
import { getCurrentSession, getHomeRouteForRole, getRouteRoles, isSessionActive, normalizeRoutePath } from "@/services/auth-store";

// as abas já têm a própria trava (app/(tabs)/_layout.tsx); aqui só as telas soltas
const TAB_ROUTES = new Set(["/", "/student", "/training", "/feedbacks", "/profile", "/evolution", "/messages", "/timer", "/admin", "/assessments"]);

/**
 * Trava das telas fora das abas (ex.: /trainer-contacts): quem não tem o papel
 * da tela volta para a própria home. Age uma vez por tela, para não brigar
 * com os redirecionamentos do login e das abas.
 */
export function RouteGuard() {
  const pathname = usePathname();
  const handled = useRef<string | null>(null);

  // lê a sessão só quando a tela muda: assinar a sessão no topo do app reinicia a navegação em ciclo
  useEffect(() => {
    if (!pathname) return;
    const route = normalizeRoutePath(pathname);
    if (TAB_ROUTES.has(route)) return;
    const roles = getRouteRoles(route);
    if (!roles.length) return;
    let alive = true;
    void getCurrentSession()
      .then((session) => {
        if (!alive || !session || !isSessionActive(session) || session.user.role === "SUPER_ADMIN") return;
        if (roles.includes(session.user.role) || handled.current === route) return;
        handled.current = route;
        router.replace(getHomeRouteForRole(session.user.role) as never);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [pathname]);

  return null;
}
