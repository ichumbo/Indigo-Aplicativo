import { router, usePathname } from "expo-router";
import { useEffect } from "react";
import { useCurrentSession } from "@/hooks/use-current-session";
import { canAccessRoute, getHomeRouteForRole, isSessionActive } from "@/services/auth-store";

/**
 * Trava central de acesso: telas fora das abas (ex.: /trainer-contacts) também
 * respeitam o papel. Aluno que abre tela do personal por link volta para a home dele.
 * Sem sessão não faz nada: login e abas já cuidam disso.
 */
export function RouteGuard() {
  const pathname = usePathname();
  const { session, loadingSession } = useCurrentSession();

  useEffect(() => {
    if (loadingSession || !session || !isSessionActive(session)) return;
    if (!pathname) return;
    if (canAccessRoute(session, pathname)) return;
    router.replace(getHomeRouteForRole(session.user.role) as never);
  }, [loadingSession, pathname, session]);

  return null;
}
