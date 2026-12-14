import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Ionicons } from "@expo/vector-icons";

import type {
  TrainingExercisePrescription,
  TrainingLevel,
  TrainingSession,
} from "@/services/training-plan-store";

/**
 * Modelos de treino do personal. Mesmo formato e mesma chave de storage usados
 * pela tela antiga (trainer-profile-tool-screen), para não perder nada salvo.
 */
export type TemplateExercise = {
  id: string;
  name: string;
  muscleGroup: string;
  sets: number;
  reps: string;
  load?: string;
  restSeconds?: number;
  technique?: string;
  videoUrl?: string;
  notes?: string;
};

export type WorkoutTemplate = {
  id: string;
  name: string;
  focus: string;
  level: string;
  sessions: string;
  estimatedDuration?: string;
  muscleGroups?: string[];
  description?: string;
  warmupInstructions?: string;
  videoUrl?: string;
  videoTitle?: string;
  equipments?: string[];
  postWorkoutQuestions?: {
    askRpe: boolean;
    askPain: boolean;
    askNotes: boolean;
    customQuestions: string[];
  };
  exercises?: TemplateExercise[];
};

export const DEFAULT_TEMPLATES: WorkoutTemplate[] = [
  {
    id: "tpl-strength-a",
    name: "Força base",
    focus: "Força",
    level: "Intermediário",
    sessions: "4x semana",
    estimatedDuration: "60 min",
    muscleGroups: ["Peitoral", "Tríceps", "Ombros"],
    description: "Treino de força focado no desenvolvimento de força máxima e hipertrofia de peitorais e tríceps com controle excêntrico.",
    warmupInstructions: "5 min de cardio leve + mobilidade articular de ombros e punhos com elástico.",
    videoUrl: "https://www.youtube.com/watch?v=rT7DgCr-3pg",
    videoTitle: "Orientações gerais de execução e postura",
    equipments: ["Barra", "Halteres", "Banco", "Polia"],
    postWorkoutQuestions: {
      askRpe: true,
      askPain: true,
      askNotes: true,
      customQuestions: [
        "Conseguiu manter o tempo de descanso de 90s?",
        "Qual foi a carga máxima alcançada no supino?",
      ],
    },
    exercises: [
      {
        id: "ex-1",
        name: "Supino Reto com Barra",
        muscleGroup: "Peitoral",
        sets: 4,
        reps: "6 - 8",
        load: "80% 1RM",
        restSeconds: 90,
        technique: "Normal",
        videoUrl: "https://www.youtube.com/watch?v=rT7DgCr-3pg",
        notes: "Manter escápulas aduzidas e controle estrito na descida.",
      },
      {
        id: "ex-2",
        name: "Supino Inclinado com Halteres",
        muscleGroup: "Peitoral",
        sets: 3,
        reps: "10 - 12",
        load: "24 kg/lado",
        restSeconds: 60,
        technique: "Drop-set",
        notes: "Última série com drop de 20% do peso até a falha concêntrica.",
      },
      {
        id: "ex-3",
        name: "Tríceps Corda na Polia",
        muscleGroup: "Tríceps",
        sets: 4,
        reps: "12 - 15",
        load: "35 kg",
        restSeconds: 45,
        technique: "Rest-pause",
        notes: "Abrir a corda no final do movimento e segurar 1s.",
      },
    ],
  },
  {
    id: "tpl-hypertrophy",
    name: "Hipertrofia enxuta",
    focus: "Hipertrofia",
    level: "Intermediário",
    sessions: "5x semana",
    estimatedDuration: "50 min",
    muscleGroups: ["Costas", "Bíceps"],
    description: "Foco em densidade dorsal e pico de contração dos flexores de cotovelo com volume equalizado.",
    warmupInstructions: "Aquecimento com elástico para manguito e 2 séries de ativação na polia com carga leve.",
    videoUrl: "https://www.youtube.com/watch?v=CAwf7n6Luuc",
    videoTitle: "Técnica de puxada e ativação de grande dorsal",
    equipments: ["Polia", "Halteres", "Barra"],
    postWorkoutQuestions: {
      askRpe: true,
      askPain: true,
      askNotes: true,
      customQuestions: ["Sentiu a ativação correta das costas sem fadiga prematura no antebraço?"],
    },
    exercises: [
      {
        id: "ex-4",
        name: "Puxada Alta Frente",
        muscleGroup: "Costas",
        sets: 4,
        reps: "10 - 12",
        load: "55 kg",
        restSeconds: 60,
        technique: "Pirâmide",
        notes: "Puxar em direção à clavícula sem balançar o tronco.",
      },
      {
        id: "ex-5",
        name: "Remada Curvada com Barra",
        muscleGroup: "Costas",
        sets: 4,
        reps: "8 - 10",
        load: "60 kg",
        restSeconds: 75,
        technique: "Normal",
        notes: "Coluna neutra e tronco estabilizado a 45 graus.",
      },
      {
        id: "ex-6",
        name: "Rosca Direta na Barra W",
        muscleGroup: "Bíceps",
        sets: 3,
        reps: "10 - 12",
        load: "12 kg/lado",
        restSeconds: 45,
        technique: "Super-slow",
        notes: "Cadência 3-1-2 (3s na descida excêntrica).",
      },
    ],
  },
  {
    id: "tpl-return",
    name: "Retorno progressivo",
    focus: "Readaptação",
    level: "Iniciante",
    sessions: "3x semana",
    estimatedDuration: "40 min",
    muscleGroups: ["Quadríceps", "Costas", "Peitoral", "Core"],
    description: "Treino regenerativo e de readaptação muscular articular para retorno seguro aos treinos.",
    warmupInstructions: "10 min de caminhada + mobilidade articular global de quadril e tornozelos.",
    equipments: ["Máquinas", "Halteres", "Peso Corporal"],
    postWorkoutQuestions: {
      askRpe: true,
      askPain: true,
      askNotes: true,
      customQuestions: ["Sentiu algum desconforto articular durante ou após a sessão?"],
    },
    exercises: [
      {
        id: "ex-7",
        name: "Leg Press 45°",
        muscleGroup: "Quadríceps",
        sets: 3,
        reps: "12 - 15",
        load: "80 kg",
        restSeconds: 60,
        technique: "Normal",
        notes: "Movimento controlado sem hiperestender os joelhos.",
      },
      {
        id: "ex-8",
        name: "Puxada Articulada Máquina",
        muscleGroup: "Costas",
        sets: 3,
        reps: "12 - 15",
        load: "30 kg",
        restSeconds: 60,
        technique: "Normal",
      },
    ],
  },
  {
    id: "tpl-conditioning",
    name: "Condicionamento 30'",
    focus: "Cardio e core",
    level: "Todos",
    sessions: "2x semana",
    estimatedDuration: "30 min",
    muscleGroups: ["Core", "Posterior"],
    description: "Circuito intervalado de alta densidade focado em VO2 máx, queima calórica e estabilidade central.",
    warmupInstructions: "Mobilidade dinâmica de quadril e polichinelos leves.",
    equipments: ["Peso Corporal", "Elásticos", "Halteres"],
    postWorkoutQuestions: {
      askRpe: true,
      askPain: false,
      askNotes: false,
      customQuestions: [],
    },
    exercises: [
      {
        id: "ex-10",
        name: "Prancha Abdominal",
        muscleGroup: "Core",
        sets: 3,
        reps: "45s",
        load: "Corporal",
        restSeconds: 30,
        technique: "Normal",
      },
      {
        id: "ex-11",
        name: "Kettlebell Swing",
        muscleGroup: "Glúteos",
        sets: 4,
        reps: "15",
        load: "Moderada",
        restSeconds: 45,
        technique: "Normal",
      },
    ],
  },
];
export const FOCUS_OPTIONS = [
  "Hipertrofia",
  "Força",
  "Definição",
  "Resistência",
  "Funcional",
  "Readaptação",
  "Cardio e core",
];

export type IoniconName = keyof typeof Ionicons.glyphMap;

export const FOCUS_ITEMS: { id: string; label: string; icon: IoniconName }[] = [
  { id: "Hipertrofia", label: "Hipertrofia", icon: "barbell-outline" },
  { id: "Força", label: "Força", icon: "trophy-outline" },
  { id: "Definição", label: "Definição", icon: "flame-outline" },
  { id: "Resistência", label: "Resistência", icon: "speedometer-outline" },
  { id: "Funcional", label: "Funcional", icon: "body-outline" },
  { id: "Readaptação", label: "Readaptação", icon: "shield-checkmark-outline" },
  { id: "Cardio e core", label: "Cardio & Core", icon: "heart-outline" },
];

export const LEVEL_OPTIONS = ["Iniciante", "Intermediário", "Avançado", "Todos"];

export const FREQUENCY_OPTIONS = [
  "2x semana",
  "3x semana",
  "4x semana",
  "5x semana",
  "6x semana",
  "Livre",
];

export const DURATION_OPTIONS = ["30 min", "45 min", "60 min", "75 min", "90 min"];

export const MUSCLE_GROUP_OPTIONS = [
  "Peitoral",
  "Costas",
  "Quadríceps",
  "Posterior",
  "Glúteos",
  "Ombros",
  "Tríceps",
  "Bíceps",
  "Core",
  "Panturrilhas",
];

export const EQUIPMENT_OPTIONS = [
  "Halteres",
  "Barra",
  "Polia",
  "Máquinas",
  "Peso Corporal",
  "Elásticos",
  "Banco",
  "Kettlebell",
];

export const TECHNIQUE_OPTIONS = [
  "Normal",
  "Drop-set",
  "Rest-pause",
  "Bi-set",
  "Pirâmide",
  "Super-slow",
  "FST-7",
  "Cluster",
];

export function getTemplatesStorageKey(trainerId: string) {
  return `@dragoncorp/trainer-profile-tools/${trainerId}/templates/v1`;
}

/** Quais alunos receberam cada modelo (templateId -> studentIds). */
export function getTemplateUsageStorageKey(trainerId: string) {
  return `@dragoncorp/trainer-templates/${trainerId}/usage/v1`;
}

export type TemplateUsage = Record<string, string[]>;

async function readJson<T>(key: string, fallback: T): Promise<T> {
  const stored = await AsyncStorage.getItem(key);
  if (!stored) return fallback;
  try {
    return JSON.parse(stored) as T;
  } catch {
    return fallback;
  }
}

export async function loadTemplates(trainerId: string): Promise<WorkoutTemplate[]> {
  const stored = await readJson<WorkoutTemplate[]>(getTemplatesStorageKey(trainerId), DEFAULT_TEMPLATES);
  return Array.isArray(stored) && stored.length ? stored : DEFAULT_TEMPLATES;
}

export async function persistTemplates(trainerId: string, templates: WorkoutTemplate[]) {
  await AsyncStorage.setItem(getTemplatesStorageKey(trainerId), JSON.stringify(templates));
}

export async function loadTemplateUsage(trainerId: string): Promise<TemplateUsage> {
  const stored = await readJson<TemplateUsage>(getTemplateUsageStorageKey(trainerId), {});
  return stored && typeof stored === "object" ? stored : {};
}

export async function persistTemplateUsage(trainerId: string, usage: TemplateUsage) {
  await AsyncStorage.setItem(getTemplateUsageStorageKey(trainerId), JSON.stringify(usage));
}

export function createTemplateDraft(): WorkoutTemplate {
  return {
    id: `template-${Date.now()}`,
    name: "",
    focus: "Hipertrofia",
    level: "Intermediário",
    sessions: "4x semana",
    estimatedDuration: "60 min",
    muscleGroups: ["Peitoral"],
    description: "",
    warmupInstructions: "",
    videoUrl: "",
    videoTitle: "",
    equipments: ["Halteres", "Barra"],
    postWorkoutQuestions: { askRpe: true, askPain: true, askNotes: true, customQuestions: [] },
    exercises: [],
  };
}

export function createExerciseId() {
  return `ex-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
}

export function duplicateTemplateData(template: WorkoutTemplate): WorkoutTemplate {
  return {
    ...template,
    id: `template-${Date.now()}`,
    name: `${template.name} (Cópia)`,
    exercises: template.exercises?.map((e) => ({ ...e, id: createExerciseId() })),
  };
}

export function normalizeText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

export function getFocusIcon(focus: string): IoniconName {
  return FOCUS_ITEMS.find((item) => item.id === focus)?.icon ?? "barbell-outline";
}

function parseFirstNumber(value?: string): number | undefined {
  const match = value?.match(/\d+(?:[.,]\d+)?/);
  return match ? Number(match[0].replace(",", ".")) : undefined;
}

function toTrainingLevel(level: string): TrainingLevel {
  const key = normalizeText(level);
  if (key.startsWith("inic")) return "iniciante";
  if (key.startsWith("avan")) return "avancado";
  if (key.startsWith("todos") || key.startsWith("misto")) return "misto";
  return "intermediario";
}

function fromTrainingLevel(level: TrainingLevel): string {
  if (level === "iniciante") return "Iniciante";
  if (level === "avancado") return "Avançado";
  if (level === "misto") return "Todos";
  return "Intermediário";
}

/** Converte o modelo nas prescrições usadas pelo plano de treino do aluno. */
export function templateToPrescriptions(template: WorkoutTemplate): TrainingExercisePrescription[] {
  return (template.exercises ?? []).map((ex, index) => {
    const repsNumbers = (ex.reps.match(/\d+/g) ?? []).map(Number);
    const load = parseFirstNumber(ex.load);
    const isBodyweight = /corporal|bodyweight/i.test(ex.load ?? "");
    return {
      id: `${ex.id || "ex"}-${Date.now().toString(36)}-${index}`,
      name: ex.name,
      type: "main",
      muscleGroup: ex.muscleGroup || "Geral",
      order: index + 1,
      plannedSets: Math.max(1, ex.sets || 1),
      plannedReps: repsNumbers[0],
      plannedRepsMin: repsNumbers[0],
      plannedRepsMax: repsNumbers[1] ?? repsNumbers[0],
      plannedLoad: isBodyweight ? undefined : load,
      loadUnit: isBodyweight ? "bodyweight" : load !== undefined ? "kg" : "none",
      restSeconds: ex.restSeconds,
      observation: [ex.technique && ex.technique !== "Normal" ? ex.technique : "", ex.notes ?? ""]
        .filter(Boolean)
        .join(" · ") || undefined,
      videoUrl: ex.videoUrl || undefined,
      unilateral: false,
      warmupSet: false,
      validSet: true,
    };
  });
}

export function templateToSessionFields(template: WorkoutTemplate) {
  return {
    name: template.name,
    objective: template.focus || "Treino",
    description: template.description,
    muscleGroups: template.muscleGroups ?? [],
    level: toTrainingLevel(template.level),
    estimatedDurationMinutes: parseFirstNumber(template.estimatedDuration) ?? 60,
    recommendedDays: [] as string[],
    instructions: template.warmupInstructions,
    exercises: templateToPrescriptions(template),
  };
}

/** Cria um modelo a partir de uma sessão de treino existente de um aluno. */
export function sessionToTemplate(session: TrainingSession, studentName: string): WorkoutTemplate | null {
  const version = session.versions.find((v) => v.id === session.activeVersionId) ?? session.versions[session.versions.length - 1];
  if (!version) return null;
  const base = createTemplateDraft();
  return {
    ...base,
    name: `${version.name} (de ${studentName.split(" ")[0]})`,
    focus: version.objective || base.focus,
    level: fromTrainingLevel(version.level),
    estimatedDuration: `${version.estimatedDurationMinutes || 60} min`,
    muscleGroups: version.muscleGroups?.length ? version.muscleGroups : base.muscleGroups,
    description: version.description ?? "",
    warmupInstructions: version.instructions ?? "",
    exercises: version.exercises.map((ex) => {
      const reps =
        ex.plannedRepsMin && ex.plannedRepsMax && ex.plannedRepsMax !== ex.plannedRepsMin
          ? `${ex.plannedRepsMin} - ${ex.plannedRepsMax}`
          : ex.plannedReps
            ? String(ex.plannedReps)
            : "10 - 12";
      return {
        id: createExerciseId(),
        name: ex.name,
        muscleGroup: ex.muscleGroup || "Geral",
        sets: ex.plannedSets || 3,
        reps,
        load:
          ex.loadUnit === "bodyweight"
            ? "Peso corporal"
            : ex.plannedLoad !== undefined
              ? `${ex.plannedLoad} ${ex.loadUnit === "lb" ? "lb" : "kg"}`
              : "",
        restSeconds: ex.restSeconds,
        technique: "Normal",
        videoUrl: ex.videoUrl,
        notes: ex.observation,
      };
    }),
  };
}
