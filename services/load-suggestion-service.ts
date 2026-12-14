// Carga sugerida com base na última execução concluída do mesmo exercício.
//
// REGRA (dupla progressão):
// 1. Base = maior carga das séries válidas (concluídas, tipo "working", sem aquecimento)
//    da última execução concluída que tenha esse exercício com carga.
// 2. Topo da faixa = plannedRepsMax ?? plannedReps. Piso = plannedRepsMin ?? plannedReps.
// 3. AUMENTAR se TODAS as séries válidas bateram o topo da faixa:
//    incremento = 5% da base arredondado ao passo do equipamento (mínimo 1 passo).
//      - kg com base < 20 kg (halteres/cabos leves): passo 1 kg
//      - kg com base >= 20 kg (barra/máquina):      passo 2,5 kg
//      - lb: passo 5 lb
//    Ex.: 45 kg -> 5% = 2,25 -> 2,5 -> 47,5 kg. 100 kg -> 105 kg. 12 kg -> 13 kg.
//    Se a base não é múltiplo do passo, o resultado é só o múltiplo vizinho
//    (aumento: acima, 78 -> 80; redução: abaixo, 78 -> 77,5). Sempre cai na grade.
// 4. REDUZIR (mesmo cálculo, para baixo) se alguma série caiu muito:
//    reps < piso - 2 OU reps < 80% do piso.
// 5. Caso contrário MANTER a carga (buscar mais reps).
// Sem faixa prescrita -> MANTER. Unidades sem carga (bodyweight/level/none) -> sem sugestão.

export type LoadSuggestionUnit = "kg" | "lb" | "level" | "bodyweight" | "none";

export type PreviousSetLike = {
  exerciseId: string;
  executedLoad?: number;
  executedReps?: number;
  completed: boolean;
  warmup?: boolean;
  setType?: string;
};

export type ExecutionLike = {
  status: string;
  startedAt: string;
  sets: PreviousSetLike[];
};

export type LoadPrescriptionLike = {
  loadUnit: LoadSuggestionUnit;
  plannedReps?: number;
  plannedRepsMin?: number;
  plannedRepsMax?: number;
};

export type LoadSuggestionAction = "increase" | "keep" | "decrease";

export type LoadSuggestion = {
  action: LoadSuggestionAction;
  lastLoad: number;
  lastReps?: number;
  suggestedLoad: number;
  unit: "kg" | "lb";
  reason: string;
};

export type LastExerciseSets = {
  date: string;
  sets: { load: number; reps?: number }[];
};

function isWorkingSet(set: PreviousSetLike) {
  if (!set.completed || set.warmup) return false;
  if (set.setType && set.setType !== "working") return false;
  return true;
}

export function getLastExerciseSets(executions: ExecutionLike[], exerciseId: string): LastExerciseSets | undefined {
  const sorted = executions
    .filter((execution) => execution.status === "completed")
    .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());

  for (const execution of sorted) {
    const sets = execution.sets
      .filter((set) => set.exerciseId === exerciseId && isWorkingSet(set))
      .filter((set) => typeof set.executedLoad === "number" && Number.isFinite(set.executedLoad) && set.executedLoad > 0)
      .map((set) => ({ load: set.executedLoad as number, reps: set.executedReps }));
    if (sets.length) return { date: execution.startedAt, sets };
  }
  return undefined;
}

export function getLoadStep(load: number, unit: "kg" | "lb"): number {
  if (unit === "lb") return 5;
  return load < 20 ? 1 : 2.5;
}

export function roundToStep(value: number, step: number): number {
  return Math.round(value / step) * step;
}

export function suggestLoad(
  prescription: LoadPrescriptionLike,
  last: LastExerciseSets | undefined,
): LoadSuggestion | undefined {
  if (!last || !last.sets.length) return undefined;
  if (prescription.loadUnit !== "kg" && prescription.loadUnit !== "lb") return undefined;
  const unit = prescription.loadUnit;

  const lastLoad = Math.max(...last.sets.map((set) => set.load));
  const lastReps = last.sets.find((set) => set.load === lastLoad)?.reps;
  const step = getLoadStep(lastLoad, unit);
  const delta = Math.max(step, roundToStep(lastLoad * 0.05, step));
  // Fora da grade do equipamento (ex.: 78 kg com passo 2,5): só encaixa no múltiplo vizinho.
  const onGrid = Math.abs(lastLoad / step - Math.round(lastLoad / step)) < 1e-9;
  const top = prescription.plannedRepsMax ?? prescription.plannedReps;
  const floor = prescription.plannedRepsMin ?? prescription.plannedReps;
  const reps = last.sets.map((set) => set.reps).filter((value): value is number => typeof value === "number");
  const allRepsKnown = reps.length === last.sets.length;

  if (top && allRepsKnown && reps.every((value) => value >= top)) {
    return {
      action: "increase",
      lastLoad,
      lastReps,
      suggestedLoad: onGrid ? lastLoad + delta : Math.ceil(lastLoad / step) * step,
      unit,
      reason: `Bateu ${top} reps em todas as series`,
    };
  }

  if (floor && reps.some((value) => value < floor - 2 || value < floor * 0.8)) {
    return {
      action: "decrease",
      lastLoad,
      lastReps,
      suggestedLoad: Math.max(0, onGrid ? lastLoad - delta : Math.floor(lastLoad / step) * step),
      unit,
      reason: `Ficou abaixo de ${floor} reps`,
    };
  }

  return { action: "keep", lastLoad, lastReps, suggestedLoad: lastLoad, unit, reason: "Mantenha e busque mais reps" };
}

export function formatLoadNumber(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded).replace(".", ",");
}
