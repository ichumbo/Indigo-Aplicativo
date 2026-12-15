import { useMemo } from 'react';
import { useWorkspace } from '../../workspace/WorkspaceContext';
import type { CounterKey } from './nav';

export function todayKey(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function useCounters(): Record<CounterKey, number> {
  const { students, agenda, unreadMessages, stats, notifications, pendingFeedbacks } = useWorkspace();
  return useMemo(() => {
    let active = 0;
    let attention = 0;
    let expiring = 0;
    for (const s of students) {
      if (s.active) active += 1;
      if (s.reasons.some((r) => r.severity === 'danger' || r.severity === 'warning' || r.key === 'feedback')) attention += 1;
      if (s.reasons.some((r) => r.key === 'expiring' || r.key === 'expired')) expiring += 1;
    }
    const today = todayKey();
    let unreadNotif = 0;
    for (const n of notifications) if (!n.read) unreadNotif += 1;
    return {
      students: active,
      attention,
      expiring,
      messages: unreadMessages,
      feedbacks: pendingFeedbacks,
      agendaToday: agenda.filter((e) => e.date === today).length,
      notifications: notifications.length ? unreadNotif : (stats?.unreadNotifications ?? 0),
    };
  }, [students, agenda, unreadMessages, stats, notifications, pendingFeedbacks]);
}
