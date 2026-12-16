import { useEffect } from "react";
import { AppState, StyleSheet, View } from "react-native";

import { onboarding, setOnboardingAccessToken, useOnboarding } from "./onboarding-store";
import { TourOverlay } from "./tour-overlay";

type Props = {
  userId: string | undefined;
  role: string | undefined;
  accessToken: string | undefined;
  /** Rota da aba ativa ("index", "students"...) ou "outside" quando há tela por cima. */
  screen: string;
  accent: string;
};

/** Liga o motor de tutoriais à sessão e à navegação das abas. Montado em app/(tabs)/_layout. */
export function OnboardingHost({ userId, role, accessToken, screen, accent }: Props) {
  const snap = useOnboarding();

  useEffect(() => {
    setOnboardingAccessToken(accessToken ?? null);
  }, [accessToken]);

  // Carrega o progresso do usuário; ao sair (logout/troca de conta) guarda e limpa.
  useEffect(() => {
    if (!userId || !role) return;
    void onboarding.load({ id: userId, role });
    return () => {
      void onboarding.unload();
    };
  }, [userId, role]);

  // Tela atual → tour contextual (primeiro acesso) ou retomada do passo exato.
  useEffect(() => {
    if (!snap.ready || snap.user?.id !== userId) return;
    // pequeno atraso: deixa a tela montar os alvos reais antes do spotlight
    const t = setTimeout(() => onboarding.setScreen(screen), 450);
    return () => clearTimeout(t);
  }, [screen, snap.ready, snap.user?.id, userId]);

  // Segundo plano: envia o progresso pendente. Volta: mantém o passo atual.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") void onboarding.flushRemote();
    });
    return () => sub.remove();
  }, []);

  if (screen === "outside") return null;
  return (
    <View style={styles.layer}>
      <TourOverlay accent={accent} />
    </View>
  );
}

const styles = StyleSheet.create({
  // acima da barra de abas (zIndex 10000)
  layer: { ...StyleSheet.absoluteFill, zIndex: 20000, elevation: 30, pointerEvents: "box-none" },
});
