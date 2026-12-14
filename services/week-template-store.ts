import AsyncStorage from "@react-native-async-storage/async-storage";

import type { AerobicProtocolRecord } from "./aerobic-protocol-store";
import type {
  TrainingExercisePrescription,
  TrainingSessionInput,
  TrainingSessionSection,
  TrainingSessionVersion,
} from "./training-plan-store";

/**
 * Modelos de semana: o personal salva a semana de um aluno (musculação e/ou aeróbio)
 * e aplica a vários alunos de uma vez. Cada aplicação gera cópias independentes
 * (IDs novos) e nunca apaga treinos existentes do aluno.
 */

export type WeekTemplateSession = {
  name: string;
  identifier?: string;
  objective: string;
  description?: string;
  muscleGroups: string[];
  level: TrainingSessionInput["level"];
  estimatedDurationMinutes: number;
  recommendedDays: string[];
  order: number;
  instructions?: string;
  requiresSupervision?: boolean;
  privateTrainerNotes?: string;
  coverUrl?: string;
  sections: TrainingSessionSection[];
  exercises: TrainingExercisePrescription[];
};

export type WeekTemplateAerobic = Pick<
  AerobicProtocolRecord,
  "title" | "objective" | "prescriptionMode" | "daysPrescription" | "mesocycleWeeks" | "notes"
>;

export type WeekTemplate = {
  id: string;
  trainerId: string;
  name: string;
  description?: string;
  sourceStudentId?: string;
  sourceStudentName?: string;
  /** validade dada às cópias (dias a partir da aplicação) */
  validityDays: number;
  sessions: WeekTemplateSession[];
  aerobic: WeekTemplateAerobic[];
  createdAt: string;
  updatedAt: string;
};

export type WeekTemplateTarget = { id: string; name: string };

export type WeekTemplateApplyDeps = {
  ensurePlan: (studentId: string, trainerId: string) => Promise<{ id: string }>;
  countExistingSessions: (studentId: string, trainerId: string) => Promise<number>;
  createSession: (input: TrainingSessionInput, trainerId: string) => Promise<unknown>;
  saveAerobic: (record: AerobicProtocolRecord) => Promise<unknown>;
};

export type WeekTemplateApplyResult = {
  applied: string[];
  /** alunos que já tinham treino e não foram confirmados */
  needsConfirmation: string[];
  failed: { studentId: string; error: string }[];
  sessionsCreated: number;
  aerobicCreated: number;
};

const STORAGE_PREFIX = "@dragoncorp/week-templates/v1:";
const DEFAULT_VALIDITY_DAYS = 30;

function createId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function addDays(base: Date, days: number) {
  return new Date(base.getTime() + days * 24 * 60 * 60 * 1000).toISOString();
}

// ---------- persistência ----------

export async function listWeekTemplates(trainerId: string): Promise<WeekTemplate[]> {
  try {
    const raw = await AsyncStorage.getItem(`${STORAGE_PREFIX}${trainerId}`);
    const list = raw ? (JSON.parse(raw) as WeekTemplate[]) : [];
    return Array.isArray(list) ? list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) : [];
  } catch {
    return [];
  }
}

async function writeTemplates(trainerId: string, list: WeekTemplate[]) {
  await AsyncStorage.setItem(`${STORAGE_PREFIX}${trainerId}`, JSON.stringify(list));
}

export async function saveWeekTemplate(template: WeekTemplate): Promise<WeekTemplate> {
  const list = await listWeekTemplates(template.trainerId);
  const next = { ...template, updatedAt: new Date().toISOString() };
  await writeTemplates(template.trainerId, [next, ...list.filter((item) => item.id !== template.id)]);
  return next;
}

export async function deleteWeekTemplate(trainerId: string, templateId: string) {
  const list = await listWeekTemplates(trainerId);
  await writeTemplates(trainerId, list.filter((item) => item.id !== templateId));
}

// ---------- montar modelo ----------

export function sessionVersionToTemplate(version: TrainingSessionVersion): WeekTemplateSession {
  return clone({
    name: version.name,
    identifier: version.identifier,
    objective: version.objective,
    description: version.description,
    muscleGroups: version.muscleGroups ?? [],
    level: version.level,
    estimatedDurationMinutes: version.estimatedDurationMinutes,
    recommendedDays: version.recommendedDays ?? [],
    order: version.order,
    instructions: version.instructions,
    requiresSupervision: version.requiresSupervision,
    privateTrainerNotes: version.privateTrainerNotes,
    coverUrl: version.coverUrl,
    sections: version.sections ?? [],
    exercises: version.exercises ?? [],
  });
}

export function aerobicToTemplate(record: AerobicProtocolRecord): WeekTemplateAerobic {
  return clone({
    title: record.title,
    objective: record.objective,
    prescriptionMode: record.prescriptionMode,
    daysPrescription: record.daysPrescription ?? [],
    mesocycleWeeks: record.mesocycleWeeks,
    notes: record.notes,
  });
}

export function buildWeekTemplate(input: {
  trainerId: string;
  name: string;
  description?: string;
  sourceStudentId?: string;
  sourceStudentName?: string;
  validityDays?: number;
  sessions: WeekTemplateSession[];
  aerobic?: WeekTemplateAerobic[];
}): WeekTemplate {
  const now = new Date().toISOString();
  return {
    id: createId("week-template"),
    trainerId: input.trainerId,
    name: input.name.trim() || "Modelo de semana",
    description: input.description?.trim() || undefined,
    sourceStudentId: input.sourceStudentId,
    sourceStudentName: input.sourceStudentName,
    validityDays: input.validityDays && input.validityDays > 0 ? input.validityDays : DEFAULT_VALIDITY_DAYS,
    sessions: clone(input.sessions),
    aerobic: clone(input.aerobic ?? []),
    createdAt: now,
    updatedAt: now,
  };
}

/** Salva a semana atual de um aluno (treinos ativos + aeróbios liberados) como modelo. */
export async function saveWeekTemplateFromStudent(input: {
  trainerId: string;
  studentId: string;
  studentName?: string;
  name: string;
  description?: string;
  includeStrength?: boolean;
  includeAerobic?: boolean;
}): Promise<WeekTemplate> {
  const includeStrength = input.includeStrength !== false;
  const includeAerobic = input.includeAerobic !== false;
  const [training, aerobicStore] = await Promise.all([
    import("./training-plan-store"),
    import("./aerobic-protocol-store"),
  ]);

  let sessions: WeekTemplateSession[] = [];
  let validityDays = DEFAULT_VALIDITY_DAYS;
  if (includeStrength) {
    try {
      const dashboard = await training.getTrainingDashboard(input.studentId, input.trainerId, "trainer", "trainer");
      const versions = dashboard.sessions
        .filter((session) => session.status !== "arquivado" && session.status !== "substituido")
        .map((session) => training.getActiveVersion(session));
      sessions = versions.map(sessionVersionToTemplate);
      const spans = versions
        .map((version) => (new Date(version.validUntil).getTime() - new Date(version.validFrom).getTime()) / 86400000)
        .filter((days) => Number.isFinite(days) && days > 0);
      if (spans.length) validityDays = Math.round(Math.max(...spans));
    } catch {
      sessions = [];
    }
  }

  let aerobic: WeekTemplateAerobic[] = [];
  if (includeAerobic) {
    const protocols = await aerobicStore.listAerobicProtocols(input.trainerId, input.studentId);
    aerobic = protocols
      .filter((protocol) => protocol.status === "assigned" || protocol.status === "approved")
      .map(aerobicToTemplate);
  }

  if (!sessions.length && !aerobic.length) {
    throw new Error("Este aluno ainda não tem treinos para salvar como modelo.");
  }

  return saveWeekTemplate(
    buildWeekTemplate({
      trainerId: input.trainerId,
      name: input.name,
      description: input.description,
      sourceStudentId: input.studentId,
      sourceStudentName: input.studentName,
      validityDays,
      sessions,
      aerobic,
    }),
  );
}

// ---------- aplicar ----------

/** Gera entradas de sessão com IDs novos (seções, exercícios e combinações remapeados). */
export function buildSessionInputsForStudent(
  template: WeekTemplate,
  planId: string,
  now: Date = new Date(),
): TrainingSessionInput[] {
  return template.sessions.map((source) => {
    const session = clone(source);
    const sectionMap = new Map<string, string>();
    const sections = session.sections.map((section, index) => {
      const id = createId("section");
      sectionMap.set(section.id, id);
      return { ...section, id, order: index };
    });
    const comboMap = new Map<string, string>();
    const exercises = session.exercises.map((exercise) => {
      let combinationId = exercise.combinationId;
      if (combinationId) {
        if (!comboMap.has(combinationId)) comboMap.set(combinationId, createId("combo"));
        combinationId = comboMap.get(combinationId);
      }
      return {
        ...exercise,
        id: createId("exercise"),
        sectionId: exercise.sectionId ? sectionMap.get(exercise.sectionId) : undefined,
        combinationId,
      };
    });
    return {
      planId,
      name: session.name,
      identifier: session.identifier,
      objective: session.objective,
      description: session.description,
      muscleGroups: session.muscleGroups,
      level: session.level,
      estimatedDurationMinutes: session.estimatedDurationMinutes,
      validFrom: now.toISOString(),
      validUntil: addDays(now, template.validityDays),
      recommendedDays: session.recommendedDays,
      order: session.order,
      instructions: session.instructions,
      requiresSupervision: session.requiresSupervision,
      privateTrainerNotes: session.privateTrainerNotes,
      coverUrl: session.coverUrl,
      sections,
      exercises,
      publishMode: "now",
    };
  });
}

export function buildAerobicRecordsForStudent(
  template: WeekTemplate,
  student: WeekTemplateTarget,
  now: Date = new Date(),
): AerobicProtocolRecord[] {
  const iso = now.toISOString();
  return template.aerobic.map((source) => {
    const copy = clone(source);
    return {
      ...copy,
      id: createId("aerobic"),
      trainerId: template.trainerId,
      studentId: student.id,
      studentName: student.name,
      daysPrescription: copy.daysPrescription.map((day) => ({ ...day, id: createId("aerobic-day") })),
      version: 1,
      status: "assigned",
      assignedAt: iso,
      approvedAt: iso,
      createdAt: iso,
      updatedAt: iso,
    };
  });
}

/** Alunos da seleção que já têm treino ativo (precisam de confirmação antes de receber o modelo). */
export async function findStudentsWithExistingWorkouts(
  trainerId: string,
  studentIds: string[],
  deps?: Partial<WeekTemplateApplyDeps>,
): Promise<string[]> {
  const resolved = await resolveDeps(deps);
  const result: string[] = [];
  for (const studentId of studentIds) {
    if ((await resolved.countExistingSessions(studentId, trainerId)) > 0) result.push(studentId);
  }
  return result;
}

/**
 * Aplica o modelo a cada aluno selecionado. Nunca remove treinos existentes:
 * alunos que já têm treino só recebem o modelo se estiverem em `confirmedStudentIds`.
 */
export async function applyWeekTemplateToStudents(
  template: WeekTemplate,
  students: WeekTemplateTarget[],
  options: { confirmedStudentIds?: string[]; now?: Date } = {},
  deps?: Partial<WeekTemplateApplyDeps>,
): Promise<WeekTemplateApplyResult> {
  const resolved = await resolveDeps(deps);
  const confirmed = new Set(options.confirmedStudentIds ?? []);
  const now = options.now ?? new Date();
  const result: WeekTemplateApplyResult = {
    applied: [],
    needsConfirmation: [],
    failed: [],
    sessionsCreated: 0,
    aerobicCreated: 0,
  };
  const unique = students.filter((student, index) => students.findIndex((s) => s.id === student.id) === index);

  for (const student of unique) {
    try {
      if (template.sessions.length && !confirmed.has(student.id)) {
        const existing = await resolved.countExistingSessions(student.id, template.trainerId);
        if (existing > 0) {
          result.needsConfirmation.push(student.id);
          continue;
        }
      }
      if (template.sessions.length) {
        const plan = await resolved.ensurePlan(student.id, template.trainerId);
        for (const input of buildSessionInputsForStudent(template, plan.id, now)) {
          try {
            await resolved.createSession(input, template.trainerId);
          } catch {
            // treino incompleto para publicação: entra como rascunho para o personal revisar
            await resolved.createSession({ ...input, publishMode: "draft" }, template.trainerId);
          }
          result.sessionsCreated += 1;
        }
      }
      for (const record of buildAerobicRecordsForStudent(template, student, now)) {
        await resolved.saveAerobic(record);
        result.aerobicCreated += 1;
      }
      result.applied.push(student.id);
    } catch (error) {
      result.failed.push({ studentId: student.id, error: error instanceof Error ? error.message : String(error) });
    }
  }
  return result;
}

async function resolveDeps(deps?: Partial<WeekTemplateApplyDeps>): Promise<WeekTemplateApplyDeps> {
  if (deps?.ensurePlan && deps.countExistingSessions && deps.createSession && deps.saveAerobic) {
    return deps as WeekTemplateApplyDeps;
  }
  const [training, aerobicStore] = await Promise.all([
    import("./training-plan-store"),
    import("./aerobic-protocol-store"),
  ]);
  const defaults: WeekTemplateApplyDeps = {
    ensurePlan: (studentId, trainerId) => training.ensureTrainingPlanForStudent(studentId, trainerId),
    countExistingSessions: async (studentId, trainerId) => {
      try {
        const dashboard = await training.getTrainingDashboard(studentId, trainerId, "trainer", "trainer");
        return dashboard.sessions.filter((s) => s.status !== "arquivado" && s.status !== "substituido").length;
      } catch {
        return 0;
      }
    },
    createSession: (input, trainerId) => training.createTrainingSession(input, trainerId),
    saveAerobic: (record) => aerobicStore.saveAerobicProtocol(record),
  };
  return { ...defaults, ...deps };
}

// ---------- grupos de alunos ----------

export type StudentGroup = { id: string; label: string; query: string; studentIds?: string[] };

export function studentGroupsStorageKey(trainerId: string) {
  return `@dragoncorp/custom-filters/${trainerId}`;
}

/** Mesma regra dos grupos da tela de alunos: marcado no grupo ou contém a palavra-chave. */
export function studentMatchesGroup(
  student: { id: string; name: string; searchText?: string; objective?: string },
  group: Pick<StudentGroup, "query" | "studentIds">,
): boolean {
  if (group.studentIds?.includes(student.id)) return true;
  const q = group.query.trim();
  if (!q) return false;
  return (
    (student.searchText ?? "").includes(q) ||
    (student.objective ? student.objective.toLowerCase().includes(q) : false) ||
    student.name.toLowerCase().includes(q)
  );
}

export async function listStudentGroups(trainerId: string): Promise<StudentGroup[]> {
  try {
    const raw = await AsyncStorage.getItem(studentGroupsStorageKey(trainerId));
    const list = raw ? (JSON.parse(raw) as StudentGroup[]) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}
