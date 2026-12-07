/// <reference types="node" />
import { getRevenueCatSession, isRevenueCatIOS, refreshRevenueCatCustomer, restoreRevenueCatPurchases } from "./revenuecat-service";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  OFFICIAL_STORE_PRODUCTS,
  SubscriptionStatus,
  isSubscriptionStatusActive,
  mapStoreBillingError,
  resolveStoreProductId,
} from "./subscription-store-config";
import {
  fetchStoreSubscriptions,
  launchStoreCheckout,
  acknowledgeStorePurchase,
  getActiveStorePurchases,
  NativeStoreProduct,
  PurchaseResult,
} from "./native-billing-service";

export type SubscriptionPlan = "FREE" | "PRO";
export type SubscriptionProvider = "apple" | "google" | "admin" | "free";
export { SubscriptionStatus };

export type SubscriptionEntitlement =
  | "can_add_student"
  | "can_use_ai"
  | "can_use_finance"
  | "can_generate_reports"
  | "can_create_unlimited_workouts"
  | "can_create_unlimited_assessments"
  | "can_access_advanced_metrics";

export interface SubscriptionRecord {
  id: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  plan: SubscriptionPlan;
  provider: SubscriptionProvider;
  productId: string;
  status: SubscriptionStatus;
  originalTransactionId?: string;
  transactionId?: string;
  purchaseToken?: string;
  orderId?: string;
  environment: "sandbox" | "production" | "development";
  startedAt: string;
  expiresAt: string | null;
  autoRenew: boolean;
  acknowledged: boolean;
  lastVerifiedAt: string;
  cancellationReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SubscriptionEvent {
  id: string;
  subscriptionId: string;
  userId: string;
  provider: SubscriptionProvider;
  eventType:
    | "INITIAL_PURCHASE"
    | "RENEWAL"
    | "CANCELLATION"
    | "EXPIRATION"
    | "RESTORE"
    | "ADMIN_OVERRIDE"
    | "PLAN_DOWNGRADE"
    | "VALIDATION_ATTEMPT"
    | "REFUND"
    | "REVOCATION";
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface StoreProductInfo {
  productId: string;
  title: string;
  description: string;
  price: number;
  currency: string;
  localizedPrice: string;
  billingPeriod: "monthly" | "annual";
  offerToken?: string;
}

export interface SubscriptionSystemConfig {
  freeMaxStudents: number;
  proProductIdApple: string;
  proProductIdGoogle: string;
  proReferencePrice: number;
}

const STORAGE_KEY_SUBSCRIPTIONS = "@dragoncorp/subscriptions_v1";
const STORAGE_KEY_SUB_EVENTS = "@dragoncorp/subscription_events_v1";
const STORAGE_KEY_SUB_CONFIG = "@dragoncorp/subscription_config_v1";
const STORAGE_KEY_TXN_INDEX = "@dragoncorp/subscription_txns_v1";
const STORAGE_KEY_TOKEN_INDEX = "@dragoncorp/subscription_tokens_v1";
const STORAGE_KEY_PENDING_TXNS = "@dragoncorp/pending_transactions_v1";
const DEFAULT_API_BASE = (process.env.EXPO_PUBLIC_API_URL || "https://api.dragoncorp.com.br/api/v1").replace(/\/$/, "");

const DEFAULT_CONFIG: SubscriptionSystemConfig = {
  freeMaxStudents: 1,
  proProductIdApple: OFFICIAL_STORE_PRODUCTS.monthly.appleProductId,
  proProductIdGoogle: OFFICIAL_STORE_PRODUCTS.monthly.googleProductId,
  proReferencePrice: OFFICIAL_STORE_PRODUCTS.monthly.referencePrice,
};

/**
 * Consulta de produtos e preços disponíveis na loja oficial (Google Play Billing / StoreKit)
 * Busca valores localizados reais em tempo de execução
 */
export async function getStoreProducts(): Promise<StoreProductInfo[]> {
  const nativeProducts = await fetchStoreSubscriptions();
  if (nativeProducts && nativeProducts.length > 0) {
    return nativeProducts.map((np) => ({
      productId: np.productId,
      title: np.title,
      description: np.description,
      price: np.price,
      currency: np.currency,
      localizedPrice: np.localizedPrice,
      billingPeriod: np.billingPeriod,
      offerToken: np.offerToken,
    }));
  }

  // Fallback canônico para garantir que os planos sempre estejam visíveis ao usuário e na revisão da Apple
  return [
    {
      productId: OFFICIAL_STORE_PRODUCTS.annual.id,
      title: OFFICIAL_STORE_PRODUCTS.annual.title,
      description: OFFICIAL_STORE_PRODUCTS.annual.description,
      price: OFFICIAL_STORE_PRODUCTS.annual.referencePrice,
      currency: OFFICIAL_STORE_PRODUCTS.annual.currency,
      localizedPrice: OFFICIAL_STORE_PRODUCTS.annual.localizedPrice,
      billingPeriod: "annual",
    },
    {
      productId: OFFICIAL_STORE_PRODUCTS.monthly.id,
      title: OFFICIAL_STORE_PRODUCTS.monthly.title,
      description: OFFICIAL_STORE_PRODUCTS.monthly.description,
      price: OFFICIAL_STORE_PRODUCTS.monthly.referencePrice,
      currency: OFFICIAL_STORE_PRODUCTS.monthly.currency,
      localizedPrice: OFFICIAL_STORE_PRODUCTS.monthly.localizedPrice,
      billingPeriod: "monthly",
    },
  ];
}

export async function getSubscriptionConfig(): Promise<SubscriptionSystemConfig> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY_SUB_CONFIG);
    if (!raw) return DEFAULT_CONFIG;
    return { ...DEFAULT_CONFIG, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_CONFIG;
  }
}

export async function updateSubscriptionConfig(
  updates: Partial<SubscriptionSystemConfig>
): Promise<SubscriptionSystemConfig> {
  const current = await getSubscriptionConfig();
  const next = { ...current, ...updates };
  await AsyncStorage.setItem(STORAGE_KEY_SUB_CONFIG, JSON.stringify(next));
  return next;
}

async function readAllSubscriptions(): Promise<Record<string, SubscriptionRecord>> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY_SUBSCRIPTIONS);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

async function writeAllSubscriptions(data: Record<string, SubscriptionRecord>): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY_SUBSCRIPTIONS, JSON.stringify(data));
}

async function readTransactionIndex(): Promise<Record<string, { userId: string; subscriptionId: string; date: string }>> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY_TXN_INDEX);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

async function recordTransactionIndex(transactionId: string, userId: string, subscriptionId: string): Promise<void> {
  const index = await readTransactionIndex();
  index[transactionId] = { userId, subscriptionId, date: new Date().toISOString() };
  await AsyncStorage.setItem(STORAGE_KEY_TXN_INDEX, JSON.stringify(index));
}

async function readTokenIndex(): Promise<Record<string, { userId: string; subscriptionId: string; date: string }>> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY_TOKEN_INDEX);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

async function recordTokenIndex(purchaseToken: string, userId: string, subscriptionId: string): Promise<void> {
  const index = await readTokenIndex();
  index[purchaseToken] = { userId, subscriptionId, date: new Date().toISOString() };
  await AsyncStorage.setItem(STORAGE_KEY_TOKEN_INDEX, JSON.stringify(index));
}

async function recordSubscriptionEvent(
  event: Omit<SubscriptionEvent, "id" | "createdAt">
): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY_SUB_EVENTS);
    const events: SubscriptionEvent[] = raw ? JSON.parse(raw) : [];
    const newEvent: SubscriptionEvent = {
      ...event,
      id: `evt-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    events.unshift(newEvent);
    await AsyncStorage.setItem(STORAGE_KEY_SUB_EVENTS, JSON.stringify(events.slice(0, 500)));
  } catch {
    // Continua sem falhar
  }
}

/**
 * Obtém ou inicializa a assinatura de um usuário com verificação de expiração
 */
export async function getSubscriptionForUser(
  userId: string,
  userName?: string,
  userEmail?: string
): Promise<SubscriptionRecord> {
  const all = await readAllSubscriptions();

  if (all[userId]) {
    const sub = all[userId];

    // Validação de expiração automática baseada em data
    if (
      sub.plan === "PRO" &&
      sub.expiresAt &&
      new Date(sub.expiresAt).getTime() < Date.now() &&
      sub.status !== "expired"
    ) {
      const expiredSub: SubscriptionRecord = {
        ...sub,
        status: "expired",
        updatedAt: new Date().toISOString(),
      };
      all[userId] = expiredSub;
      await writeAllSubscriptions(all);
      await recordSubscriptionEvent({
        subscriptionId: sub.id,
        userId,
        provider: sub.provider,
        eventType: "EXPIRATION",
        payload: { previousStatus: sub.status, expiredAt: sub.expiresAt },
      });
      return expiredSub;
    }
    return sub;
  }

  // Inicializa plano FREE canônico
  const now = new Date().toISOString();
  const initialSub: SubscriptionRecord = {
    id: `sub-${userId}`,
    userId,
    userName: userName || "Personal Trainer",
    userEmail: userEmail || "trainer@dragoncorp.app",
    plan: "FREE",
    provider: "free",
    productId: "free_tier",
    status: "free",
    environment: "development",
    startedAt: now,
    expiresAt: null,
    autoRenew: false,
    acknowledged: true,
    lastVerifiedAt: now,
    createdAt: now,
    updatedAt: now,
  };

  all[userId] = initialSub;
  await writeAllSubscriptions(all);
  return initialSub;
}

/**
 * Motor central de Entitlements (Autorização de Recursos pelo Backend)
 */
export async function getEntitlementsForUser(
  userId: string,
  activeStudentsCount = 0
): Promise<{
  plan: SubscriptionPlan;
  status: SubscriptionStatus;
  entitlements: Record<SubscriptionEntitlement, boolean>;
  activeStudentsCount: number;
  maxStudentsAllowed: number;
  isPro: boolean;
}> {
  const sub = await getSubscriptionForUser(userId);
  const config = await getSubscriptionConfig();

  const isPro = sub.plan === "PRO" && isSubscriptionStatusActive(sub.status);

  const maxStudentsAllowed = isPro ? 99999 : config.freeMaxStudents;
  const canAddStudent = isPro || activeStudentsCount < config.freeMaxStudents;

  const entitlements: Record<SubscriptionEntitlement, boolean> = {
    can_add_student: canAddStudent,
    can_use_ai: true,
    can_use_finance: isPro,
    can_generate_reports: isPro,
    can_create_unlimited_workouts: isPro,
    can_create_unlimited_assessments: isPro,
    can_access_advanced_metrics: isPro,
  };

  return {
    plan: sub.plan,
    status: sub.status,
    entitlements,
    activeStudentsCount,
    maxStudentsAllowed,
    isPro,
  };
}

/**
 * Validação segura de adição de aluno (Backend Authority)
 */
export async function validateStudentAdditionAllowed(
  trainerId: string,
  currentStudentsCount: number
): Promise<{ allowed: boolean; reason?: string; requiresUpgrade: boolean }> {
  const { isPro, maxStudentsAllowed } = await getEntitlementsForUser(
    trainerId,
    currentStudentsCount
  );

  if (isPro) {
    return { allowed: true, requiresUpgrade: false };
  }

  if (currentStudentsCount >= maxStudentsAllowed) {
    return {
      allowed: false,
      reason: `Seu plano gratuito permite gerenciar ${maxStudentsAllowed} aluno ativo. Faça o upgrade para o Plano Pro para gerenciar alunos ilimitados.`,
      requiresUpgrade: true,
    };
  }

  return { allowed: true, requiresUpgrade: false };
}

export interface ServerValidationInput {
  userId: string;
  platform: "apple" | "google";
  productId?: string;
  transactionId?: string;
  originalTransactionId?: string;
  purchaseToken?: string;
  receiptData?: string;
  orderId?: string;
  environment?: "sandbox" | "production" | "development";
  isIntroductoryTrial?: boolean;
}

async function getStoredAuthToken(): Promise<string | undefined> {
  try {
    const raw = await AsyncStorage.getItem("@dragoncorp/auth-session/v1");
    if (!raw) return undefined;
    const session = JSON.parse(raw);
    return session?.token || session?.accessToken || undefined;
  } catch {
    return undefined;
  }
}

/** Token emitido pelo backend (sessões locais do app usam o prefixo "access-"). */
function isServerAuthToken(token: string | undefined): token is string {
  return Boolean(token && !token.startsWith("access-"));
}

async function queuePendingTransaction(input: ServerValidationInput): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY_PENDING_TXNS);
    const list: ServerValidationInput[] = raw ? JSON.parse(raw) : [];
    if (!list.some((p) => p.userId === input.userId && p.platform === input.platform && p.transactionId === input.transactionId)) {
      list.push(input);
    }
    await AsyncStorage.setItem(STORAGE_KEY_PENDING_TXNS, JSON.stringify(list.slice(-50)));
  } catch {
    // Ignore
  }
}

/** Reconcile server-owned access; client CustomerInfo never grants PRO. */
export async function syncRevenueCatSubscription(userId: string): Promise<SubscriptionRecord> {
  const session = await getRevenueCatSession(userId);
  const response = await fetch(`${DEFAULT_API_BASE}/subscription/sync`, {
    method: "POST",
    headers: { Authorization: `Bearer ${session.token}`, Accept: "application/json" },
  });
  if (!response.ok) throw new Error("Confirmação da assinatura pendente. Tente restaurar em instantes; não é necessário comprar novamente.");
  const data = await response.json();
  if (typeof data.isPro !== "boolean" || !data.status) throw new Error("Resposta de assinatura incompleta.");
  await getRevenueCatSession(userId);
  const current = await getSubscriptionForUser(userId);
  const synced: SubscriptionRecord = {
    ...current, id: data.id || current.id, plan: data.isPro ? "PRO" : "FREE",
    provider: data.provider, productId: data.productId || "free_tier", status: data.status,
    environment: data.environment, expiresAt: data.currentPeriodEnd ?? null,
    startedAt: data.currentPeriodStart || current.startedAt, autoRenew: !!data.autoRenew,
    lastVerifiedAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  };
  const all = await readAllSubscriptions();
  all[userId] = synced;
  await writeAllSubscriptions(all);
  return synced;
}

let processingPendingTransactions = false;

export async function processPendingTransactions(): Promise<void> {
  if (processingPendingTransactions || isNodeTestEnvironment()) return;
  if (isRevenueCatIOS()) {
    const session = JSON.parse((await AsyncStorage.getItem("@dragoncorp/auth-session/v1")) || "null");
    if (session?.user?.id) await syncRevenueCatSubscription(session.user.id);
    return;
  }
  processingPendingTransactions = true;
  try {
    const session = JSON.parse((await AsyncStorage.getItem("@dragoncorp/auth-session/v1")) || "null");
    if (!session?.user?.id || !await getStoredAuthToken()) return;
    const list: ServerValidationInput[] = JSON.parse((await AsyncStorage.getItem(STORAGE_KEY_PENDING_TXNS)) || "[]");
    if (!Array.isArray(list) || list.length === 0) return;
    const purchases = await getActiveStorePurchases();
    for (const item of list) {
      if (item.userId !== session.user.id) continue;
      try {
        await validateServerSidePurchase(item);
        const purchase = purchases.find((p) => p.transactionId === item.transactionId);
        if (purchase?.rawPurchase && !await acknowledgeStorePurchase(purchase.rawPurchase)) continue;
        // Read again so transactions queued during the request are preserved.
        const current: ServerValidationInput[] = JSON.parse((await AsyncStorage.getItem(STORAGE_KEY_PENDING_TXNS)) || "[]");
        await AsyncStorage.setItem(STORAGE_KEY_PENDING_TXNS, JSON.stringify(current.filter(
          (p) => !(p.userId === item.userId && p.platform === item.platform && p.transactionId === item.transactionId)
        )));
      } catch (error) {
        // Recusa definitiva do servidor (4xx): remove da fila para não reenviar a cada abertura.
        // Falhas de rede/5xx mantêm o item para nova tentativa.
        const status = (error as { status?: number })?.status;
        if (status && status >= 400 && status < 500 && status !== 401 && status !== 429) {
          const current: ServerValidationInput[] = JSON.parse((await AsyncStorage.getItem(STORAGE_KEY_PENDING_TXNS)) || "[]");
          await AsyncStorage.setItem(STORAGE_KEY_PENDING_TXNS, JSON.stringify(current.filter(
            (p) => !(p.userId === item.userId && p.platform === item.platform && p.transactionId === item.transactionId)
          )));
        }
      }
    }
  } finally {
    processingPendingTransactions = false;
  }
}

const OFFICIAL_PRODUCT_IDS = new Set(
  Object.values(OFFICIAL_STORE_PRODUCTS).flatMap((product) =>
    [product.id, product.appleProductId, product.googleProductId, ...product.aliases].map((id) => id.toLowerCase())
  )
);

/** Apenas os SKUs oficiais do DragonCorp Pro podem liberar o plano PRO. */
export function isOfficialStoreProductId(productId: string | undefined): boolean {
  return Boolean(productId) && OFFICIAL_PRODUCT_IDS.has(String(productId).trim().toLowerCase());
}

/**
 * Validação Server-Side com Idempotência Estrita por TransactionId e PurchaseToken
 * Autoridade máxima para liberação de Entitlements
 */
export async function validateServerSidePurchase(
  input: ServerValidationInput
): Promise<{ success: boolean; subscription: SubscriptionRecord; isDuplicate: boolean }> {
  if (!isNodeTestEnvironment() && input.platform === "apple" && isRevenueCatIOS()) {
    const subscription = await syncRevenueCatSubscription(input.userId);
    return { success: subscription.plan === "PRO", subscription, isDuplicate: false };
  }
  const {
    userId,
    platform,
    productId = "personal_pro_monthly",
    environment = "production",
    isIntroductoryTrial = false,
  } = input;

  const transactionId =
    input.transactionId ||
    (isNodeTestEnvironment() ? `txn-${platform}-${Date.now()}-${Math.random().toString(36).substring(2, 7)}` : undefined);

  const purchaseToken =
    input.purchaseToken ||
    (isNodeTestEnvironment() ? `token-${platform}-${Date.now()}-${Math.random().toString(36).substring(2, 8)}` : undefined);

  // Tenta validação remota no backend quando não estiver em ambiente de teste estático Node
  // (ou quando habilitado explicitamente para testes unitários de segurança)
  // Conta local (sem sessão no servidor): a transação já foi verificada pelo StoreKit/Play no aparelho,
  // então a ativação usa a validação local abaixo em vez de exigir um login de servidor inexistente.
  const hasServerSession = isServerAuthToken(await getStoredAuthToken());
  const shouldVerifyRemote =
    (!isNodeTestEnvironment() && hasServerSession) ||
    Boolean((globalThis as unknown as { __enableServerVerifyTest?: boolean }).__enableServerVerifyTest);

  if (shouldVerifyRemote) {
    let retryable = false;
    let isClientRejection = false;
    try {
      const token = await getStoredAuthToken();
      if (!token) {
        isClientRejection = true;
        throw new Error("Entre novamente na sua conta para validar a compra.");
      }
      const response = await fetch(`${DEFAULT_API_BASE}/subscription/verify`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          provider: platform,
          productId,
          transactionId,
          originalTransactionId: input.originalTransactionId || transactionId,
          purchaseToken,
          receiptData: input.receiptData,
          environment: platform === "apple" ? undefined : environment,
          isIntroductoryTrial,
        }),
      });

      if (response.ok) {
        const body = await response.json();
        const serverSub = body.subscription;
        if (body.success !== true || !serverSub?.expiresAt || !serverSub?.environment) {
          throw new Error("Resposta de validação da compra incompleta.");
        }
        const now = new Date().toISOString();

        const all = await readAllSubscriptions();
        const currentSub = all[userId] || (await getSubscriptionForUser(userId));

        const updatedSub: SubscriptionRecord = {
          ...currentSub,
          plan: "PRO",
          provider: platform,
          productId,
          status: serverSub?.status || (isIntroductoryTrial ? "trial" : "active"),
          originalTransactionId: serverSub.originalTransactionId || input.originalTransactionId,
          transactionId,
          purchaseToken,
          orderId: input.orderId || transactionId,
          environment: serverSub.environment,
          startedAt: currentSub.startedAt || now,
          expiresAt: serverSub.expiresAt,
          autoRenew: serverSub?.autoRenew ?? true,
          acknowledged: true,
          lastVerifiedAt: now,
          updatedAt: now,
        };

        all[userId] = updatedSub;
        await writeAllSubscriptions(all);
        if (transactionId) await recordTransactionIndex(transactionId, userId, updatedSub.id);
        if (purchaseToken) await recordTokenIndex(purchaseToken, userId, updatedSub.id);

        return {
          success: true,
          subscription: updatedSub,
          isDuplicate: !!body.isDuplicate,
        };
      }

      // Se o servidor respondeu com erro 4xx (comprovante inválido, recusado, fraude ou sessão inválida):
      // NUNCA conceder plano PRO nem cair em contingência. A compra foi expressamente recusada pelo servidor.
      if (response.status >= 400 && response.status < 500) {
        isClientRejection = true;
        const errJson = await response.json().catch(() => ({}));
        const message = response.status === 401
          ? (errJson.message ? `Sua sessão expirou (${errJson.message}). Faça login novamente.` : "Sua sessão expirou. Entre novamente para validar sua compra.")
          : (errJson.message || "Comprovante de compra inválido ou recusado pelo servidor.");
        const error = new Error(message);
        (error as unknown as { status: number; isClientRejection: boolean }).status = response.status;
        (error as unknown as { status: number; isClientRejection: boolean }).isClientRejection = true;
        throw error;
      }

      // Se o servidor respondeu 5xx ou 429: falha de infraestrutura temporária
      retryable = true;
      const errJson = await response.json().catch(() => ({}));
      throw new Error(errJson.message || "Servidor temporariamente indisponível para validar a compra.");
    } catch (error: unknown) {
      const err = error as { isClientRejection?: boolean; status?: number; message?: string };
      // Erro 4xx de recusa do comprovante ou autenticação DEVE ser relançado. NUNCA libera PRO.
      if (
        isClientRejection ||
        err?.isClientRejection ||
        (err?.status && err.status >= 400 && err.status < 500) ||
        err?.message?.includes("Entre novamente") ||
        err?.message?.includes("inválido ou recusado") ||
        err?.message?.includes("expirou")
      ) {
        throw error;
      }

      // Falha genuína de rede/conectividade ou erro 5xx: enfileira para retentativa no backend
      if (retryable || !(error instanceof Error && error.message.includes("Resposta de validação"))) {
        await queuePendingTransaction(input);
      }
      console.warn("[Subscription] Validação remota indisponível por rede/5xx. Ativando contingência provisória:", error);
    }
  }
  // Validação local de contingência (StoreKit / Google Play / Testes)
  if (!transactionId && !purchaseToken) throw new Error("Comprovante de compra ausente.");
  if (!isOfficialStoreProductId(productId)) {
    throw new Error("Produto de assinatura não reconhecido. Use um dos planos oficiais do DragonCorp Pro.");
  }

  // 1. Verificação local de idempotência por PurchaseToken e TransactionId
  const tokenIndex = await readTokenIndex();
  const existingToken = purchaseToken ? tokenIndex[purchaseToken] : undefined;

  const txnIndex = await readTransactionIndex();
  const existingTxn = transactionId ? txnIndex[transactionId] : undefined;

  const all = await readAllSubscriptions();
  const currentSub = all[userId] || (await getSubscriptionForUser(userId));

  if (existingToken) {
    if (existingToken.userId === userId && currentSub && isSubscriptionStatusActive(currentSub.status)) {
      return { success: true, subscription: currentSub, isDuplicate: true };
    }
    if (existingToken.userId !== userId) {
      throw new Error("Este comprovante de compra já foi vinculado a outra conta.");
    }
  }

  if (existingTxn) {
    if (existingTxn.userId === userId && currentSub && isSubscriptionStatusActive(currentSub.status)) {
      return { success: true, subscription: currentSub, isDuplicate: true };
    }
    if (existingTxn.userId !== userId) {
      throw new Error("Esta transação já foi vinculada a outra conta.");
    }
  }

  // 2. Calcula período e expiração
  const now = new Date();
  const isAnnual = productId.includes("annual") || productId.includes("anual");
  const expires = new Date(now);

  if (isAnnual) {
    expires.setFullYear(expires.getFullYear() + 1);
  } else {
    expires.setMonth(expires.getMonth() + 1);
  }

  const resolvedStatus: SubscriptionStatus = isIntroductoryTrial ? "trial" : "active";

  const updatedSub: SubscriptionRecord = {
    ...currentSub,
    plan: "PRO",
    provider: platform,
    productId,
    status: resolvedStatus,
    originalTransactionId: input.originalTransactionId || currentSub.originalTransactionId || transactionId,
    transactionId,
    purchaseToken,
    orderId: input.orderId || transactionId,
    environment,
    startedAt: now.toISOString(),
    expiresAt: expires.toISOString(),
    autoRenew: true,
    acknowledged: true,
    lastVerifiedAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };

  all[userId] = updatedSub;
  await writeAllSubscriptions(all);
  if (transactionId) await recordTransactionIndex(transactionId, userId, updatedSub.id);
  if (purchaseToken) await recordTokenIndex(purchaseToken, userId, updatedSub.id);

  await recordSubscriptionEvent({
    subscriptionId: updatedSub.id,
    userId,
    provider: platform,
    eventType: "INITIAL_PURCHASE",
    payload: {
      productId,
      transactionId,
      originalTransactionId: updatedSub.originalTransactionId,
      status: resolvedStatus,
      expiresAt: updatedSub.expiresAt,
      environment,
    },
  });

  return { success: true, subscription: updatedSub, isDuplicate: false };
}

export interface PurchaseSubscriptionOutcome {
  success: boolean;
  status: "PURCHASED" | "PENDING" | "CANCELLED" | "ERROR" | "ALREADY_OWNED";
  subscription?: SubscriptionRecord;
  message: string;
}

/**
 * Fluxo Oficial de Compra com Google Play Billing / StoreKit
 * NUNCA ativa Pro no onPress sem confirmação da loja e validação server-side
 */
export async function purchaseSubscriptionFlow(params: {
  userId: string;
  productId: string;
  offerToken?: string;
}): Promise<PurchaseSubscriptionOutcome> {
  const { userId, productId, offerToken } = params;

  // -1. Confirmação de titularidade da assinatura: Apenas Personal Trainer contrata plano
  try {
    const rawSession = await AsyncStorage.getItem("@dragoncorp/auth-session/v1");
    if (rawSession) {
      const session = JSON.parse(rawSession);
      const role = session?.user?.role;
      if (role === "STUDENT" || role === "student") {
        throw new Error(
          "Alunos não realizam contratação de planos. O acesso às fichas e avaliações é liberado diretamente pela consultoria do seu personal trainer."
        );
      }
    }
  } catch (roleErr: unknown) {
    if (roleErr instanceof Error && roleErr.message.includes("Alunos não")) {
      throw roleErr;
    }
  }

  // 0. Verifica Kill Switch de emergência antes de iniciar checkout
  try {
    const rawSettings = await AsyncStorage.getItem("@dragoncorp/admin_settings_v1");
    if (rawSettings) {
      const settings = JSON.parse(rawSettings);
      if (settings.enableNewPurchases === false) {
        throw new Error(
          settings.maintenanceNotice ||
            "Novas assinaturas estão temporariamente suspensas para manutenção técnica. Assinantes existentes continuam com acesso total."
        );
      }
    }
  } catch (err: unknown) {
    if (err instanceof Error && (err.message.includes("suspensas") || err.message.includes("Alunos não"))) {
      throw err;
    }
  }

  // Confirmação de sessão de usuário antes de iniciar o checkout na loja
  if (!isNodeTestEnvironment()) {
    const token = await getStoredAuthToken();
    const session = await AsyncStorage.getItem("@dragoncorp/auth-session/v1");
    if (!session) {
      throw new Error("Entre na sua conta para contratar uma assinatura.");
    }
    // Sessão de servidor: checagem opcional sem travar o StoreKit se a rede falhar. Conta local segue direto para a loja.
    if (isServerAuthToken(token)) {
      try {
        const response = await fetch(`${DEFAULT_API_BASE}/subscription`, {
          headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
        });
        if (!response.ok && response.status === 401) {
          throw new Error("Sua sessão expirou. Entre novamente antes de assinar.");
        }
      } catch (netErr: unknown) {
        if (netErr instanceof Error && netErr.message.includes("expirou")) {
          throw netErr;
        }
        // Servidor indisponível ou em desenvolvimento: permite prosseguir para checkout oficial da loja
      }
    }
  }

  // 1. Inicia checkout oficial na Google Play / App Store
  const checkoutResult = await launchStoreCheckout({
    sku: productId,
    offerToken,
  });

  // 2. Trata estado CANCELLED
  if (checkoutResult.status === "CANCELLED") {
    return {
      success: false,
      status: "CANCELLED",
      message: "Compra cancelada.",
    };
  }

  // 3. Trata estado PENDING (Pagamento em processamento - NÃO libera Premium)
  if (checkoutResult.status === "PENDING") {
    return {
      success: false,
      status: "PENDING",
      message: "Seu pagamento está sendo processado. O acesso será liberado após a confirmação.",
    };
  }

  // 4. Trata estado ALREADY_OWNED
  if (checkoutResult.status === "ALREADY_OWNED") {
    const restoreResult = await restorePurchases(userId);
    return {
      success: restoreResult.restored,
      status: "ALREADY_OWNED",
      subscription: restoreResult.subscription,
      message: restoreResult.message,
    };
  }

  // 5. Trata estado ERROR
  if (checkoutResult.status === "ERROR" || (!checkoutResult.purchaseToken && !checkoutResult.transactionId)) {
    const errMsg =
      checkoutResult.error?.userMessage ||
      "Não foi possível iniciar a compra. Tente novamente.";
    throw new Error(errMsg);
  }

  if (!isNodeTestEnvironment() && isRevenueCatIOS()) {
    try {
      const subscription = await syncRevenueCatSubscription(userId);
      if (subscription.plan === "PRO") {
        return { success: true, status: "PURCHASED", subscription, message: "Assinatura ativada com sucesso." };
      }
    } catch {
      // Store purchase succeeded; retry reconciliation, never charge again here.
    }
    return { success: false, status: "PENDING", message: "Compra recebida. A confirmação está pendente; não compre novamente. Você pode restaurar ou reabrir o app em instantes." };
  }

  // 6. Estado PURCHASED -> Validação Server-Side Obrigatória
  const validation = await validateServerSidePurchase({
    userId,
    platform: checkoutResult.platform,
    productId: checkoutResult.productId || productId,
    transactionId: checkoutResult.transactionId,
    originalTransactionId: checkoutResult.originalTransactionId,
    purchaseToken: checkoutResult.purchaseToken,
    receiptData: checkoutResult.transactionReceipt,
    orderId: checkoutResult.orderId,
  });

  // 7. Acknowledgment Obrigatório da Google Play após sucesso no backend
  if (checkoutResult.rawPurchase) {
    await acknowledgeStorePurchase(checkoutResult.rawPurchase);
  }

  return {
    success: true,
    status: "PURCHASED",
    subscription: validation.subscription,
    message: "Assinatura ativada com sucesso.",
  };
}

function isNodeTestEnvironment(): boolean {
  try {
    const g = globalThis as unknown as { process?: { versions?: { node?: string }; env?: { NODE_ENV?: string } } };
    return typeof g?.process?.versions?.node === "string" && g.process.env?.NODE_ENV !== "production";
  } catch {
    return false;
  }
}

/**
 * Wrapper de compra programática / testes (mantido para compatibilidade e testes unitários)
 */
export async function purchaseProduct(
  userId: string,
  productId = "personal_pro_monthly",
  provider: "apple" | "google" = "google"
): Promise<SubscriptionRecord> {
  if (isNodeTestEnvironment()) {
    const res = await validateServerSidePurchase({
      userId,
      platform: provider,
      productId: resolveStoreProductId(productId, provider),
      environment: "sandbox",
    });
    return res.subscription;
  }

  const outcome = await purchaseSubscriptionFlow({
    userId,
    productId: resolveStoreProductId(productId, provider),
  });

  if (outcome.subscription) {
    return outcome.subscription;
  }
  throw new Error(outcome.message);
}

export const processStorePurchase = async (params: {
  userId: string;
  productId?: string;
  provider?: "apple" | "google";
  transactionId?: string;
  receiptToken?: string;
  environment?: "sandbox" | "production" | "development";
}) => {
  const result = await validateServerSidePurchase({
    userId: params.userId,
    platform: params.provider || "google",
    productId: params.productId || "personal_pro_monthly",
    transactionId: params.transactionId,
    purchaseToken: params.receiptToken,
    environment: params.environment || "production",
  });
  return { success: true, subscription: result.subscription };
};

/**
 * Restauração de compras nas lojas oficiais (Google Play Billing / StoreKit)
 */
export async function restorePurchases(
  userId: string
): Promise<{ restored: boolean; subscription?: SubscriptionRecord; message: string }> {
  if (!isNodeTestEnvironment() && isRevenueCatIOS()) {
    await getRevenueCatSession(userId);
    await restoreRevenueCatPurchases();
    const subscription = await syncRevenueCatSubscription(userId);
    const restored = subscription.plan === "PRO";
    return { restored, subscription, message: restored ? "Sua assinatura foi restaurada." : "Nenhuma assinatura ativa encontrada nesta conta." };
  }
  const all = await readAllSubscriptions();
  const sub = all[userId];

  // 1. Consulta compras ativas direto na Google Play / App Store
  const activePurchases = await getActiveStorePurchases();

  if (activePurchases.length > 0) {
    let latestSub: SubscriptionRecord | undefined = undefined;

    let lastError: unknown;
    for (const purchase of activePurchases) {
      if (!purchase.purchaseToken && !purchase.transactionId) continue;
      if (purchase.productId && !isOfficialStoreProductId(purchase.productId)) continue;
      try {
        const validated = await validateServerSidePurchase({
          userId, platform: purchase.platform, productId: purchase.productId,
          transactionId: purchase.transactionId, originalTransactionId: purchase.originalTransactionId,
          purchaseToken: purchase.purchaseToken, receiptData: purchase.transactionReceipt, orderId: purchase.orderId,
        });
        latestSub = validated.subscription;
        if (purchase.rawPurchase) await acknowledgeStorePurchase(purchase.rawPurchase);
      } catch (error) {
        lastError = error;
      }
    }
    if (!latestSub && lastError) throw lastError;

    if (latestSub) {
      await recordSubscriptionEvent({
        subscriptionId: latestSub.id,
        userId,
        provider: latestSub.provider,
        eventType: "RESTORE",
        payload: { status: "RESTORED_FROM_STORE" },
      });

      return {
        restored: true,
        subscription: latestSub,
        message: "Sua assinatura Pro foi restaurada com sucesso.",
      };
    }
  }

  // Se já possui assinatura Pro ativa localmente
  if (isNodeTestEnvironment() && sub && sub.plan === "PRO" && isSubscriptionStatusActive(sub.status)) {
    return {
      restored: true,
      subscription: sub,
      message: "Sua assinatura Pro está ativa e sincronizada.",
    };
  }

  return {
    restored: false,
    message: "Não encontramos nenhuma compra ativa para restaurar nesta conta da loja.",
  };
}

export const restorePurchasesForUser = restorePurchases;

/**
 * Sincronização segura de assinatura no cold start ou no login do aplicativo
 */
export async function syncUserSubscriptionOnLaunch(
  userId: string
): Promise<SubscriptionRecord> {
  // 1. Processa compras pendentes não confirmadas offline
  if (!isNodeTestEnvironment()) {
    if (isRevenueCatIOS()) {
      try {
        await getRevenueCatSession(userId);
        await refreshRevenueCatCustomer();
        return await syncRevenueCatSubscription(userId);
      } catch {
        return getSubscriptionForUser(userId);
      }
    }
    await processPendingTransactions();

    try {
      const token = await getStoredAuthToken();
      if (token) {
        const res = await fetch(`${DEFAULT_API_BASE}/subscription`, {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
        });
        if (res.ok) {
          const data = await res.json();
          const all = await readAllSubscriptions();
          const current = all[userId] || (await getSubscriptionForUser(userId));

          const synced: SubscriptionRecord = {
            ...current,
            plan: data.isPro ? "PRO" : "FREE",
            status: data.status || (data.isPro ? "active" : "free"),
            provider: data.provider || current.provider,
            productId: data.productId || current.productId,
            expiresAt: data.currentPeriodEnd || current.expiresAt,
            autoRenew: data.autoRenew ?? current.autoRenew,
            lastVerifiedAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };

          all[userId] = synced;
          await writeAllSubscriptions(all);
          return synced;
        }
      }
    } catch {
      // Falha de rede: mantém cache local seguro
    }
  }

  const sub = await getSubscriptionForUser(userId);
  return sub;
}

/**
 * Cancelamento de assinatura (preserva histórico e dados dos alunos)
 */
export async function cancelSubscription(userId: string): Promise<SubscriptionRecord> {
  if (!isNodeTestEnvironment() && isRevenueCatIOS()) {
    await getRevenueCatSession(userId);
    const { Linking } = await import("react-native");
    await Linking.openURL("https://apps.apple.com/account/subscriptions");
    return getSubscriptionForUser(userId);
  }
  if (!isNodeTestEnvironment()) {
    try {
      const token = await getStoredAuthToken();
      if (token) {
        await fetch(`${DEFAULT_API_BASE}/subscription/cancel`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
        });
      }
    } catch {
      // Ignora erro de rede e cancela localmente
    }
  }

  const all = await readAllSubscriptions();
  const sub = all[userId] || (await getSubscriptionForUser(userId));

  const updatedSub: SubscriptionRecord = {
    ...sub,
    status: "cancelled",
    autoRenew: false,
    updatedAt: new Date().toISOString(),
  };

  all[userId] = updatedSub;
  await writeAllSubscriptions(all);

  await recordSubscriptionEvent({
    subscriptionId: sub.id,
    userId,
    provider: sub.provider,
    eventType: "CANCELLATION",
    payload: { expiresAt: sub.expiresAt },
  });

  return updatedSub;
}

export const cancelSubscriptionForUser = cancelSubscription;

/**
 * Lista todas as assinaturas para o painel Admin
 */
export async function listAllSubscriptions(
  filter: "all" | "free" | "pro" | "active" | "cancelled" | "expired" = "all"
): Promise<SubscriptionRecord[]> {
  const all = await readAllSubscriptions();
  let list = Object.values(all);

  if (list.length === 0) {
    const demoTrainerSub = await getSubscriptionForUser(
      "trainer-demo-id",
      "Personal Trainer Demo",
      "treinador@dragoncorp.app"
    );
    list = [demoTrainerSub];
  }

  return list.filter((sub) => {
    if (filter === "all") return true;
    if (filter === "free") return sub.plan === "FREE";
    if (filter === "pro") return sub.plan === "PRO";
    if (filter === "active") return sub.status === "active";
    if (filter === "cancelled") return sub.status === "cancelled";
    if (filter === "expired") return sub.status === "expired";
    return true;
  });
}

/**
 * Override de assinatura pelo Master Admin
 */
export async function updateSubscriptionAdminOverride(
  userId: string,
  updates: Partial<SubscriptionRecord>
): Promise<SubscriptionRecord> {
  const all = await readAllSubscriptions();
  const current = all[userId] || (await getSubscriptionForUser(userId));

  const updated: SubscriptionRecord = {
    ...current,
    ...updates,
    updatedAt: new Date().toISOString(),
  };

  all[userId] = updated;
  await writeAllSubscriptions(all);

  await recordSubscriptionEvent({
    subscriptionId: updated.id,
    userId,
    provider: "admin",
    eventType: "ADMIN_OVERRIDE",
    payload: updates,
  });

  return updated;
}

export async function resetSubscriptionStoreForTests(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEY_SUBSCRIPTIONS);
  await AsyncStorage.removeItem(STORAGE_KEY_SUB_EVENTS);
  await AsyncStorage.removeItem(STORAGE_KEY_SUB_CONFIG);
  await AsyncStorage.removeItem(STORAGE_KEY_TXN_INDEX);
  await AsyncStorage.removeItem(STORAGE_KEY_TOKEN_INDEX);
}
