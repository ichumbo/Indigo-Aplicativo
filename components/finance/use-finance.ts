import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Platform, Share } from "react-native";

import { useCurrentSession } from "@/hooks/use-current-session";
import { FinanceState, loadFinance, subscribeFinance } from "@/services/finance-store";

/** Estado do financeiro do personal logado (ou de `trainerIdOverride`), recarregado ao focar. */
export function useFinance(trainerIdOverride?: string) {
  const { session } = useCurrentSession();
  // Só o próprio personal lê o financeiro (aluno nunca vê dados de cobrança).
  const trainerId = trainerIdOverride || (session?.user.role === "TRAINER" ? session.user.id : "");
  const [state, setState] = useState<FinanceState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    if (!trainerId) {
      if (session) {
        setError("Área disponível para profissionais.");
        setLoading(false);
      }
      return;
    }
    try {
      setError("");
      setState(await loadFinance(trainerId));
    } catch (err) {
      console.error("Erro ao carregar financeiro:", err);
      setError("Não foi possível carregar o financeiro.");
    } finally {
      setLoading(false);
    }
  }, [trainerId, session]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  useEffect(() => (trainerId ? subscribeFinance(trainerId, setState) : undefined), [trainerId]);

  return { trainerId, state, loading: loading || !session, error, reload, session };
}

/**
 * Copia texto. Web: Clipboard API. Nativo: abre a folha de compartilhar (tem "Copiar")
 * porque o projeto ainda não tem expo-clipboard instalado.
 */
export async function copyText(text: string): Promise<"copied" | "shared" | "failed"> {
  try {
    if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator.clipboard) {
      await navigator.clipboard.writeText(text);
      return "copied";
    }
    await Share.share({ message: text });
    return "shared";
  } catch {
    return "failed";
  }
}
