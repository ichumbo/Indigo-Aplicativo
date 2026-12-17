import { useEffect } from "react";
import { AppState, StyleSheet, View } from "react-native";

import { attachOnboardingUser, onboarding, setOnboardingAccessToken, useOnboarding } from "./onboarding-store";
import { TourOverlay } from "./tour-overlay";

type Props = {
  userId: string | undefined;
  role: string | undefined;
  /** Permissões do perfil (tours com "permissions" só aparecem para quem tem). */
  permissions?: string[];
  accessToken: string | undefined;
  /** Rota da aba ativa ("index", "students"...) ou "outside" quando há tela por cima. */
  screen: string;
  accent: string;
};

/** Liga o motor de tutoriais à sessão e à navegação das abas. Montado em app/(tabs)/_layout. */
export function OnboardingHost({ userId, role, permissions, accessToken, screen, accent }: Props) {
  const snap = useOnboarding();

  useEffect(() => {
    setOnboardingAccessToken(accessToken ?? null);
  }, [accessToken]);

  // Carrega o progresso do usuário; ao sair (logout/troca de conta) guarda e limpa.
  const permissionsKey = (permissions ?? []).join(",");
  useEffect(() => {
    if (!userId || !role) return;
    return attachOnboardingUser({ id: userId, role, permissions: permissionsKey ? permissionsKey.split(",") : [] });
  }, [userId, role, permissionsKey]);

  // Tela atual → tour contextual (primeiro acesso) ou retomada do passo exato.
  useEffect(() => {
    // Tela por cima das abas: não mexe no tour (o host dessa tela, se houver, assume).
    if (screen === "outside" || !snap.ready || snap.user?.id !== userId) return;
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
