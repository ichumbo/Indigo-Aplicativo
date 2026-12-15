import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { AppNotification } from '../types';
import { deriveStudents, type RawFeedback, type RawStudent, type StudentRow } from './derive';

export interface AgendaEvent {
  id: string;
  type: string;
  title: string;
  date: string;
  time: string;
  studentId?: string;
  studentName?: string;
  statusLabel?: string;
  status?: string;
  notes?: string | null;
  durationMinutes?: number;
}

export interface WorkspaceStats {
  activeStudents: number;
  activePlans: number;
  expiringPlans: number;
  recentAssessments: number;
  painAlerts: number;
  unreadNotifications: number;
  /** null quando nenhum aluno tem dado de adesão. */
  averageAdherence: number | null;
}

interface Snapshot {
  students: StudentRow[];
  stats: WorkspaceStats | null;
  agenda: AgendaEvent[];
  pendingFeedbacks: number;
  unreadMessages: number;
  notifications: AppNotification[];
}

interface WorkspaceState extends Snapshot {
  /** true só quando ainda não há nenhum dado (primeira carga). */
  loading: boolean;
  /** revalidando em segundo plano com dados já na tela. */
  refreshing: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
}

const EMPTY: Snapshot = { students: [], stats: null, agenda: [], pendingFeedbacks: 0, unreadMessages: 0, notifications: [] };
/** Dados mais novos que isso não são buscados de novo ao montar/voltar à aba. */
const FRESH_MS = 30_000;
const POLL_MS = 120_000;

/**
 * Cache em memória por usuário (stale-while-revalidate): o shell remonta com o
 * último snapshot na tela e revalida em segundo plano, sem tela de carregamento.
 */
let cache: { userId: string; at: number; data: Snapshot } | null = null;

const WorkspaceContext = createContext<WorkspaceState | null>(null);

async function fetchSnapshot(prev: Snapshot): Promise<{ data: Snapshot; studentsOk: boolean }> {
  const [dash, list, fb, ag, msg, notif] = await Promise.allSettled([
    apiClient.get('/dashboard'),
    apiClient.get('/students'),
    apiClient.get('/feedbacks', { params: { status: 'novo' } }),
    apiClient.get('/agenda'),
    apiClient.get('/messages'),
    apiClient.get('/notifications'),
  ]);
  const feedbacks: RawFeedback[] = fb.status === 'fulfilled' ? (fb.value.data?.data ?? []) : [];
  const studentsOk = list.status === 'fulfilled';
  return {
    studentsOk,
    data: {
      students: studentsOk ? deriveStudents((list.value.data?.students ?? []) as RawStudent[], feedbacks) : prev.students,
      stats: dash.status === 'fulfilled' ? (dash.value.data?.stats ?? null) : prev.stats,
      agenda: ag.status === 'fulfilled' ? (ag.value.data?.events ?? ag.value.data?.data ?? []) : prev.agenda,
      pendingFeedbacks: fb.status === 'fulfilled' ? (fb.value.data?.total ?? feedbacks.length) : prev.pendingFeedbacks,
      unreadMessages:
        msg.status === 'fulfilled'
          ? ((msg.value.data?.conversations ?? []) as { unreadCount?: number }[]).reduce((acc, c) => acc + (c.unreadCount ?? 0), 0)
          : prev.unreadMessages,
      notifications: notif.status === 'fulfilled' ? ((notif.value.data?.notifications ?? []) as AppNotification[]) : prev.notifications,
    },
  };
}

/** Carrega em paralelo os dados que alimentam shell, Início e Alunos. */
export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? '';

  const [data, setData] = useState<Snapshot>(() => (cache && cache.userId === userId ? cache.data : EMPTY));
  const [loading, setLoading] = useState(() => !(cache && cache.userId === userId));
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dataRef = useRef(data);
  const inflight = useRef<Promise<void> | null>(null);

  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  const refresh = useCallback(() => {
    // Deduplica chamadas concorrentes (foco + intervalo + botão).
    if (inflight.current) return inflight.current;
    setRefreshing(true);
    const run = fetchSnapshot(dataRef.current)
      .then(({ data: next, studentsOk }) => {
        setData(next);
        if (studentsOk) {
          cache = { userId, at: Date.now(), data: next };
          setError(null);
        } else {
          setError('Não foi possível carregar seus alunos.');
        }
      })
      .finally(() => {
        setLoading(false);
        setRefreshing(false);
        inflight.current = null;
      });
    inflight.current = run;
    return run;
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    const isStale = () => !cache || cache.userId !== userId || Date.now() - cache.at > FRESH_MS;
    if (isStale()) void refresh();
    const onVisible = () => {
      if (document.visibilityState === 'visible' && isStale()) void refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, POLL_MS);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(timer);
    };
  }, [userId, refresh]);

  const patchNotifications = useCallback(
    (fn: (list: AppNotification[]) => AppNotification[]) => {
      setData((d) => {
        const next = { ...d, notifications: fn(d.notifications) };
        if (cache && cache.userId === userId) cache = { ...cache, data: next };
        return next;
      });
    },
    [userId],
  );

  const markNotificationRead = useCallback(
    (id: string) => {
      patchNotifications((list) => list.map((n) => (n.id === id ? { ...n, read: true } : n)));
      apiClient.post(`/notifications/${id}/read`).catch(() => undefined);
    },
    [patchNotifications],
  );

  const markAllNotificationsRead = useCallback(() => {
    patchNotifications((list) => list.map((n) => ({ ...n, read: true })));
    apiClient.post('/notifications/read-all').catch(() => undefined);
  }, [patchNotifications]);

  const value = useMemo(
    () => ({ ...data, loading, refreshing, error, refresh, markNotificationRead, markAllNotificationsRead }),
    [data, loading, refreshing, error, refresh, markNotificationRead, markAllNotificationsRead],
  );
  return <WorkspaceContext value={value}>{children}</WorkspaceContext>;
}

export function useWorkspace() {
  const ctx = use(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace fora do WorkspaceProvider');
  return ctx;
}
