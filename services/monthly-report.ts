// Relatório mensal em PDF por aluno (personal ou o próprio aluno).
//
// Uso pelo aluno (ainda sem botão na UI — basta chamar):
//   await shareMonthlyReportPdf({ studentId: session.user.id, year, month, includeDeviceData: true });
// `includeDeviceData` inclui hidratação gravada neste aparelho (só faz sentido no aparelho do aluno).
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";
import { dateKey } from "@/services/activity-calendar-service";
import type { HydrationDay, LoadSet } from "@/services/achievements-logic";
import { listWeeklyCheckins } from "@/services/checkin-store";
import {
  type MonthlyReportData,
  type ReportWeightPoint,
  buildMonthlyReportData,
  buildMonthlyReportHtml,
} from "@/services/monthly-report-html";
import { getStudentHomeDashboard } from "@/services/student-home-store";
import { getTrainerBranding } from "@/services/trainer-branding-store";

export * from "@/services/monthly-report-html";

export type MonthlyReportOptions = {
  studentId: string;
  year: number;
  month: number; // 0–11
  trainerNote?: string;
  goalDays?: number;
  includeDeviceData?: boolean;
};

const HYDRATION_KEY = "@dragoncorp/hydration_records_v2";

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

/** Lê dados locais do aluno e consolida o mês (mesmas fontes de Minha atividade / Conquistas). */
export async function loadMonthlyReport(options: MonthlyReportOptions) {
  const { studentId, year, month } = options;
  const [dashboard, history, checkins, hydrationMap] = await Promise.all([
    getStudentHomeDashboard(studentId),
    readJson<unknown>(`@dragoncorp/student_checkin_history:${studentId}`, []),
    listWeeklyCheckins(studentId),
    options.includeDeviceData
      ? readJson<Record<string, Partial<HydrationDay>>>(HYDRATION_KEY, {})
      : Promise.resolve({} as Record<string, Partial<HydrationDay>>),
  ]);
  const profile = dashboard.profile;

  const keys = new Set<string>(Array.isArray(history) ? history.filter((v): v is string => typeof v === "string") : []);
  const sets: LoadSet[] = [];
  profile.executedSets?.forEach((set) => {
    const k = set.date?.split("T")[0];
    if (k) keys.add(k);
    sets.push({ exerciseName: set.exerciseName, load: set.executedLoad, unit: set.loadUnit, date: set.date });
  });
  dashboard.training?.executions?.forEach((execution) => {
    if (execution.status !== "completed") return;
    const when = execution.finishedAt ?? execution.startedAt;
    keys.add(dateKey(new Date(when)));
    execution.sets?.forEach((s) => {
      if (!s.completed) return;
      sets.push({ exerciseName: s.exerciseName, load: s.executedLoad, unit: s.loadUnit, date: s.recordedAt ?? when, warmup: s.warmup });
    });
  });

  const weights: ReportWeightPoint[] = [
    ...(profile.bodyEvolution ?? [])
      .filter((p) => typeof p.weightKg === "number")
      .map((p) => ({ date: p.date, weightKg: p.weightKg as number })),
    ...checkins.filter((c) => c.weightKg).map((c) => ({ date: c.updatedAt, weightKg: c.weightKg as number })),
  ];

  const hydration: HydrationDay[] = Object.entries(hydrationMap || {}).map(([date, r]) => ({
    date: r?.date ?? date,
    targetMl: Number(r?.targetMl) || 0,
    consumedMl: Number(r?.consumedMl) || 0,
  }));

  const data: MonthlyReportData = buildMonthlyReportData({
    year,
    month,
    studentName: profile.registration.fullName,
    trainedKeys: [...keys],
    goalDays: options.goalDays,
    weights,
    sets,
    hydration,
    checkins,
    trainerNote: options.trainerNote,
  });
  return { data, trainerId: profile.trainerId };
}

export async function generateMonthlyReportHtml(options: MonthlyReportOptions): Promise<string> {
  const { data, trainerId } = await loadMonthlyReport(options);
  const b = await getTrainerBranding(trainerId);
  return buildMonthlyReportHtml(data, {
    primaryColor: b.primaryColor,
    businessName: b.businessName,
    displayName: b.displayName,
    professionalId: b.professionalId,
    logoUrl: b.customLogoUrl,
  });
}

/** Gera o PDF e abre o compartilhamento (WhatsApp etc.). No web abre a janela de impressão. */
export async function shareMonthlyReportPdf(options: MonthlyReportOptions): Promise<"shared" | "printed" | "saved"> {
  const html = await generateMonthlyReportHtml(options);
  if (Platform.OS === "web") {
    await Print.printAsync({ html });
    return "printed";
  }
  const { uri } = await Print.printToFileAsync({ html, base64: false });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf", dialogTitle: "Relatório mensal" });
    return "shared";
  }
  return "saved";
}
