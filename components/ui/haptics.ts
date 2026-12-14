import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

/** Toque leve para navegação e seleção; silencioso no navegador e se o aparelho não suportar. */
export function tapHaptic() {
  if (Platform.OS === "web") return;
  void Haptics.selectionAsync().catch(() => undefined);
}

/** Confirmação de ação importante (salvar, concluir treino). */
export function successHaptic() {
  if (Platform.OS === "web") return;
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
}
