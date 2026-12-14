import { useEffect } from "react";

import { ReminderContext, loadReminderPrefs, remindersSupported, rescheduleStoredReminders } from "@/services/reminders-service";
import { StudentHomeDashboard, getStudentHomeDashboard } from "@/services/student-home-store";

export function reminderContextFromDashboard(dashboard: StudentHomeDashboard | null | undefined): ReminderContext {
  if (!dashboard) return {};
  return {
    planDays: (dashboard.training?.plan?.weeklySchedule ?? []).map((item) => item.day),
    nextAssessmentAt: dashboard.profile?.followUp?.nextAssessmentAt ?? null,
  };
}

/** Reagenda lembretes locais do aluno ao abrir o app. Não faz nada para o personal ou no web. */
export function useStudentReminders(studentId: string | undefined, role: string | undefined) {
  useEffect(() => {
    if (!remindersSupported || !studentId || role !== "STUDENT") return;
    let cancelled = false;
    (async () => {
      try {
        const { stored } = await loadReminderPrefs(studentId);
        if (!stored || cancelled) return;
        const dashboard = await getStudentHomeDashboard(studentId).catch(() => null);
        if (cancelled) return;
        await rescheduleStoredReminders(studentId, reminderContextFromDashboard(dashboard));
      } catch {
        // nunca quebra a abertura do app
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [studentId, role]);
}
