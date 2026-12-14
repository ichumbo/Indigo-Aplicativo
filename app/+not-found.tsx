import { Stack, useRouter } from "expo-router";
import React from "react";

import { ErrorScreen } from "@/components/internal/ErrorScreen";
import { useCurrentSession } from "@/hooks/use-current-session";
import { getHomeRouteForRole } from "@/services/auth-store";

export default function NotFoundScreen() {
  const router = useRouter();
  const { session } = useCurrentSession();

  const handleGoHome = () => {
    if (session) {
      const homeRoute = getHomeRouteForRole(session.user.role);
      router.replace(homeRoute as never);
    } else {
      router.replace("/login");
    }
  };

  const handleGoBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      handleGoHome();
    }
  };

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <ErrorScreen
        code="ERRO 404"
        title="Essa tela não existe"
        message="O link pode ter mudado ou não estar mais disponível."
        primary={{ label: "Voltar ao início", icon: "home-outline", onPress: handleGoHome }}
        secondary={router.canGoBack() ? { label: "Voltar", icon: "arrow-back", onPress: handleGoBack } : undefined}
      />
    </>
  );
}
