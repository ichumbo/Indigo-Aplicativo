import AsyncStorage from "@react-native-async-storage/async-storage";

import {
  DEFAULT_FINANCE_SETTINGS,
  FinanceCharge,
  FinancePlan,
  FinanceSettings,
  PaymentMethod,
  cancelCharge,
  markPaid,
  restoreCharge,
  syncAllCharges,
  toDateKey,
  undoPaid,
} from "@/services/finance-logic";

/**
 * Persistência local (AsyncStorage) do financeiro do personal, isolada por trainerId.
 * Formato: um único JSON por personal em `@dragoncorp/finance:<trainerId>`.
 * Ponto de troca futuro: substituir read/persist por API mantendo as assinaturas.
 */

export type FinanceState = {
  version: 1;
  plans: FinancePlan[];
  charges: FinanceCharge[];
  settings: FinanceSettings;
};

export const financeStorageKey = (trainerId: string) => `@dragoncorp/finance:${trainerId}`;
const empty = (): FinanceState => ({ version: 1, plans: [], charges: [], settings: DEFAULT_FINANCE_SETTINGS });

type Listener = (state: FinanceState) => void;
const listeners = new Map<string, Set<Listener>>();

export function subscribeFinance(trainerId: string, listener: Listener) {
  const set = listeners.get(trainerId) ?? new Set<Listener>();
  set.add(listener);
  listeners.set(trainerId, set);
  return () => {
    set.delete(listener);
  };
}

function normalize(raw: Partial<FinanceState> | null): FinanceState {
  if (!raw || typeof raw !== "object") return empty();
  const s: Partial<FinanceSettings> = raw.settings ?? {};
  return {
    version: 1,
    plans: Array.isArray(raw.plans) ? raw.plans : [],
    charges: Array.isArray(raw.charges) ? raw.charges : [],
    settings: {
      ...DEFAULT_FINANCE_SETTINGS,
      ...s,
      reminders: { ...DEFAULT_FINANCE_SETTINGS.reminders, ...(s.reminders ?? {}) },
    },
  };
}

async function read(trainerId: string): Promise<FinanceState> {
  try {
    const raw = await AsyncStorage.getItem(financeStorageKey(trainerId));
    return normalize(raw ? JSON.parse(raw) : null);
  } catch {
    return empty();
  }
}

async function persist(trainerId: string, state: FinanceState) {
  await AsyncStorage.setItem(financeStorageKey(trainerId), JSON.stringify(state));
  listeners.get(trainerId)?.forEach((l) => l(state));
  return state;
}

async function update(trainerId: string, fn: (s: FinanceState) => FinanceState) {
  return persist(trainerId, fn(await read(trainerId)));
}

/** Carrega e gera as cobranças faltantes até o fim do mês atual (idempotente). */
export async function loadFinance(trainerId: string, today = new Date()): Promise<FinanceState> {
  const state = await read(trainerId);
  const charges = syncAllCharges(state.plans, state.charges, toDateKey(today));
  if (charges === state.charges) return state;
  return persist(trainerId, { ...state, charges });
}

const newId = () => `fp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

export type PlanInput = Omit<FinancePlan, "id" | "trainerId" | "createdAt" | "updatedAt"> & { id?: string };

export async function savePlan(trainerId: string, input: PlanInput, today = new Date()) {
  const now = new Date().toISOString();
  return update(trainerId, (s) => {
    const existing = input.id
      ? s.plans.find((p) => p.id === input.id)
      : s.plans.find((p) => p.studentId === input.studentId);
    const plan: FinancePlan = {
      ...input,
      id: existing?.id ?? newId(),
      trainerId,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    const plans = existing ? s.plans.map((p) => (p.id === existing.id ? plan : p)) : [...s.plans, plan];
    // Cobranças em aberto de hoje em diante seguem o plano novo; pagas/canceladas/vencidas ficam intactas.
    const todayKey = toDateKey(today);
    const kept = s.charges.filter((c) => !(c.planId === plan.id && !c.paidAt && !c.cancelledAt && c.dueDate >= todayKey));
    return { ...s, plans, charges: syncAllCharges(plans, kept, todayKey) };
  });
}

export async function setPlanStatus(trainerId: string, planId: string, status: FinancePlan["status"]) {
  return update(trainerId, (s) => ({
    ...s,
    plans: s.plans.map((p) => (p.id === planId ? { ...p, status, updatedAt: new Date().toISOString() } : p)),
  }));
}

/** Remove o plano e as cobranças em aberto dele (histórico pago é preservado). */
export async function removePlan(trainerId: string, planId: string) {
  return update(trainerId, (s) => ({
    ...s,
    plans: s.plans.filter((p) => p.id !== planId),
    charges: s.charges.filter((c) => c.planId !== planId || Boolean(c.paidAt)),
  }));
}

function patchCharge(trainerId: string, chargeId: string, fn: (c: FinanceCharge) => FinanceCharge) {
  return update(trainerId, (s) => ({ ...s, charges: s.charges.map((c) => (c.id === chargeId ? fn(c) : c)) }));
}

export const markChargePaid = (trainerId: string, chargeId: string, method: PaymentMethod, paidAt = new Date()) =>
  patchCharge(trainerId, chargeId, (c) => markPaid(c, method, toDateKey(paidAt)));
export const undoChargePaid = (trainerId: string, chargeId: string) => patchCharge(trainerId, chargeId, undoPaid);
export const cancelFinanceCharge = (trainerId: string, chargeId: string) =>
  patchCharge(trainerId, chargeId, (c) => cancelCharge(c, toDateKey(new Date())));
export const restoreFinanceCharge = (trainerId: string, chargeId: string) =>
  patchCharge(trainerId, chargeId, restoreCharge);

export async function saveFinanceSettings(trainerId: string, patch: Partial<FinanceSettings>) {
  return update(trainerId, (s) => ({
    ...s,
    settings: { ...s.settings, ...patch, reminders: { ...s.settings.reminders, ...(patch.reminders ?? {}) } },
  }));
}
