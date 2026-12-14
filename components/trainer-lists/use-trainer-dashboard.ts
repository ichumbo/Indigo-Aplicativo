import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";

import { useCurrentSession } from "@/hooks/use-current-session";
import { TrainerHomeDashboard, getTrainerHomeDashboard } from "@/services/trainer-home-store";

/** Carrega o dashboard do personal ao focar a tela; compartilhado pelas listas do personal. */
export function useTrainerDashboard<Extra = undefined>(loadExtra?: (trainerId: string) => Promise<Extra>) {
  const { session, loadingSession } = useCurrentSession();
  const [dashboard, setDashboard] = useState<TrainerHomeDashboard | null>(null);
  const [extra, setExtra] = useState<Extra | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(
    async (asRefresh = false) => {
      if (!session) return;
      if (session.user.role !== "TRAINER") {
        setError("Área disponível para profissionais.");
        setLoading(false);
        return;
      }
      if (asRefresh) setRefreshing(true);
      else setLoading(true);
      setError("");
      try {
        const [nextDashboard, nextExtra] = await Promise.all([
          getTrainerHomeDashboard(session.user.id),
          loadExtra ? loadExtra(session.user.id) : Promise.resolve(undefined),
        ]);
        setDashboard(nextDashboard);
        setExtra(nextExtra as Extra | undefined);
      } catch (err) {
        console.error("Erro ao carregar lista do personal:", err);
        setError("Não foi possível carregar esta área.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    // loadExtra deve ser estável (função de módulo)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [session]
  );

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  return {
    session,
    dashboard,
    extra,
    loading: loadingSession || loading,
    refreshing,
    error,
    reload: load,
  };
}
