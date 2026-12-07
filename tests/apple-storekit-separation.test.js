const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const Module = require("node:module");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");

const root = process.cwd();
const outDir = path.join(root, ".temp-apple-storekit-test-build");

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const tsconfigPath = path.join(outDir, "tsconfig.json");
fs.writeFileSync(
  tsconfigPath,
  JSON.stringify(
    {
      compilerOptions: {
        target: "ES2020",
        module: "commonjs",
        moduleResolution: "node",
        skipLibCheck: true,
        outDir,
        rootDir: root,
        baseUrl: root,
        paths: {
          "@/*": ["./*"],
        },
      },
      include: [
        path.join(root, "services", "subscription-store-config.ts"),
        path.join(root, "services", "subscription-service.ts"),
        path.join(root, "services", "native-billing-service.ts"),
      ],
    },
    null,
    2
  )
);

execFileSync(
  process.platform === "win32" ? "npx.cmd" : "npx",
  ["tsc", "-p", tsconfigPath],
  { cwd: root, stdio: "inherit" }
);

process.env.NODE_PATH = path.join(root, "node_modules");
Module._initPaths();

global.__appleBillingStorage = new Map();
let currentMockPlatform = "ios";

fs.writeFileSync(
  path.join(outDir, "react-native-mock.js"),
  `
module.exports = {
  Platform: {
    get OS() {
      return global.__MOCK_PLATFORM_OS__ || "ios";
    },
    select: (obj) => {
      const os = global.__MOCK_PLATFORM_OS__ || "ios";
      return obj[os] || obj.default;
    },
  },
  Alert: { alert: () => {} },
  Linking: { openURL: async () => {}, canOpenURL: async () => true },
};
`
);

let mockIapState = {
  products: [
    {
      productId: "com.dragoncorp.pro.annual",
      title: "Plano Pro Anual",
      description: "Acesso ilimitado o ano inteiro",
      price: 199.0,
      currency: "BRL",
      localizedPrice: "R$ 199,00",
    },
    {
      productId: "com.dragoncorp.pro.monthly",
      title: "Plano Pro Mensal",
      description: "Acesso ilimitado mensal",
      price: 19.9,
      currency: "BRL",
      localizedPrice: "R$ 19,90/mês",
    },
  ],
  purchases: [],
  requestPurchaseHook: null,
  requestPurchaseCalls: [],
  getAvailablePurchasesCalls: 0,
};

fs.writeFileSync(
  path.join(outDir, "expo-iap-mock.js"),
  `
let updateCallback = null;
let errorCallback = null;

module.exports = {
  initConnection: async () => true,
  endConnection: async () => true,
  fetchProducts: async ({ skus }) => {
    return (global.__mockIapState?.products || []).filter((p) => skus.includes(p.productId));
  },
  purchaseUpdatedListener: (cb) => {
    updateCallback = cb;
    return { remove: () => { updateCallback = null; } };
  },
  purchaseErrorListener: (cb) => {
    errorCallback = cb;
    return { remove: () => { errorCallback = null; } };
  },
  requestPurchase: async (payload) => {
    global.__mockIapState?.requestPurchaseCalls?.push(payload);
    if (global.__mockIapState?.requestPurchaseHook) {
      return global.__mockIapState.requestPurchaseHook(payload, updateCallback, errorCallback);
    }
    // Default success flow
    if (updateCallback) {
      const sku = payload.request?.apple?.sku || payload.request?.google?.skus?.[0] || "com.dragoncorp.pro.monthly";
      setTimeout(() => {
        if (updateCallback) {
          updateCallback({
            productId: sku,
            transactionId: "tx-apple-" + Date.now(),
            originalTransactionIdentifierIOS: "orig-apple-" + Date.now(),
            transactionReceipt: "fake-apple-receipt-jws",
            purchaseState: "purchased",
          });
        }
      }, 10);
    }
  },
  finishTransaction: async () => true,
  getAvailablePurchases: async () => {
    if (global.__mockIapState) global.__mockIapState.getAvailablePurchasesCalls = (global.__mockIapState.getAvailablePurchasesCalls || 0) + 1;
    return global.__mockIapState?.purchases || [];
  },
};
`
);

fs.writeFileSync(
  path.join(outDir, "async-storage-mock.js"),
  `
module.exports = {
  __esModule: true,
  default: {
    getItem: async (key) => global.__appleBillingStorage.get(key) ?? null,
    setItem: async (key, val) => { global.__appleBillingStorage.set(key, val); },
    removeItem: async (key) => { global.__appleBillingStorage.delete(key); },
    multiRemove: async (keys) => { keys.forEach(k => global.__appleBillingStorage.delete(k)); },
    clear: async () => { global.__appleBillingStorage.clear(); },
  },
};
`
);

const SESSION_KEY = "@dragoncorp/auth-session/v1";
const PENDING_KEY = "@dragoncorp/pending_transactions_v1";

function setServerSession(userId) {
  global.__appleBillingStorage.set(SESSION_KEY, JSON.stringify({ user: { id: userId, role: "TRAINER" }, accessToken: "server-token" }));
}

function jsonResponse(status, body) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

// Nenhum teste pode tocar a rede real (api.dragoncorp.app nem resolve): fetch padrão falha alto.
const forbiddenFetch = async (url) => { throw new Error(`fetch não mockado no teste: ${url}`); };
global.fetch = forbiddenFetch;

/**
 * Backend fake. `verify` decide a resposta de /subscription/verify; `isPro` controla /subscription.
 * Registra todas as chamadas em `calls` para asserções.
 */
function fakeBackend({ verify = () => "ok", isPro = true } = {}) {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ url, body });
    if (url.endsWith("/subscription/verify")) {
      const outcome = verify(body);
      if (outcome === "network") throw new TypeError("Network request failed");
      if (typeof outcome === "number") return jsonResponse(outcome, { message: `rejeitado ${outcome}` });
      return jsonResponse(200, {
        success: true,
        isDuplicate: false,
        subscription: {
          status: "active", environment: "sandbox", expiresAt: "2099-01-01T00:00:00Z",
          originalTransactionId: body.originalTransactionId, autoRenew: true,
        },
      });
    }
    if (url.endsWith("/subscription")) {
      return jsonResponse(200, {
        id: "sub-server", isPro, status: isPro ? "active" : "free", provider: "apple",
        productId: isPro ? "com.dragoncorp.pro.annual" : undefined, currentPeriodEnd: isPro ? "2099-01-01T00:00:00Z" : null, autoRenew: isPro,
      });
    }
    throw new Error(`endpoint inesperado no teste: ${url}`);
  };
  return { fetchImpl, calls, verifyCalls: () => calls.filter((c) => c.url.endsWith("/subscription/verify")) };
}

/** Executa `fn` em modo produção (subscription-service só valida no servidor fora do modo de teste Node). */
async function inProduction(fn) {
  const previousEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  try { return await fn(); } finally {
    if (previousEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = previousEnv;
    global.fetch = forbiddenFetch;
  }
}

function resetIapAndStorage() {
  global.__MOCK_PLATFORM_OS__ = "ios";
  global.__appleBillingStorage.clear();
  mockIapState.purchases = [];
  mockIapState.requestPurchaseHook = null;
  mockIapState.requestPurchaseCalls = [];
  mockIapState.getAvailablePurchasesCalls = 0;
}

function pendingQueue() {
  return JSON.parse(global.__appleBillingStorage.get(PENDING_KEY) || "[]");
}

const originalResolve = Module._resolveFilename;
Module._resolveFilename = function resolveFilename(request, parent, isMain, options) {
  if (request === "react-native") {
    return path.join(outDir, "react-native-mock.js");
  }
  if (request === "@react-native-async-storage/async-storage") {
    return path.join(outDir, "async-storage-mock.js");
  }
  if (request === "expo-iap" || request === "react-native-iap") {
    return path.join(outDir, "expo-iap-mock.js");
  }
  if (request.startsWith("@/services/")) {
    const sub = request.replace("@/services/", "");
    return path.join(outDir, "services", `${sub}.js`);
  }
  return originalResolve.call(this, request, parent, isMain, options);
};

global.__mockIapState = mockIapState;
global.__MOCK_PLATFORM_OS__ = "ios";

const billingConfig = require(path.join(outDir, "services", "subscription-store-config.js"));
const nativeBilling = require(path.join(outDir, "services", "native-billing-service.js"));
const subService = require(path.join(outDir, "services", "subscription-service.js"));

// RevenueCat foi removido no iOS (stub). Envolvemos as exportações do stub real com contadores
// para provar que nenhum fluxo de compra/restauração/catálogo ainda delega ao RevenueCat.
const revenueCatStub = require(path.join(outDir, "services", "revenuecat-service.js"));
const revenueCatCalls = {};
for (const name of Object.keys(revenueCatStub)) {
  const original = revenueCatStub[name];
  if (typeof original !== "function" || name === "isRevenueCatIOS") continue;
  revenueCatCalls[name] = 0;
  revenueCatStub[name] = (...args) => { revenueCatCalls[name]++; return original(...args); };
}
function totalRevenueCatCalls() {
  return Object.values(revenueCatCalls).reduce((a, b) => a + b, 0);
}

test("1. Catálogo e IDs Oficiais Apple StoreKit (App Store Connect)", () => {
  const { OFFICIAL_STORE_PRODUCTS, resolveStoreProductId } = billingConfig;

  assert.equal(OFFICIAL_STORE_PRODUCTS.monthly.appleProductId, "com.dragoncorp.pro.monthly");
  assert.equal(OFFICIAL_STORE_PRODUCTS.annual.appleProductId, "com.dragoncorp.pro.annual");

  assert.equal(
    resolveStoreProductId("personal_pro_monthly", "apple"),
    "com.dragoncorp.pro.monthly"
  );
  assert.equal(
    resolveStoreProductId("personal_pro_annual", "apple"),
    "com.dragoncorp.pro.annual"
  );
});

test("2. Separação de Plataforma: iOS consulta SKUs Apple e Android consulta SKUs Google", () => {
  global.__MOCK_PLATFORM_OS__ = "ios";
  const iosSkus = nativeBilling.getSubscriptionSkus();
  assert.deepEqual(iosSkus, ["com.dragoncorp.pro.annual", "com.dragoncorp.pro.monthly"]);

  global.__MOCK_PLATFORM_OS__ = "android";
  const androidSkus = nativeBilling.getSubscriptionSkus();
  assert.deepEqual(androidSkus, ["dragoncorp_pro_annual", "dragoncorp_pro_monthly"]);
  global.__MOCK_PLATFORM_OS__ = "ios";
});

test("3. No iOS, checkout usa StoreKit (expo-iap) com SKU Apple, sem offerToken e sem RevenueCat", async () => {
  resetIapAndStorage();
  const rcBefore = totalRevenueCatCalls();
  assert.equal(revenueCatStub.isRevenueCatIOS(), false);

  const result = await nativeBilling.launchStoreCheckout({ sku: "com.dragoncorp.pro.annual" });

  assert.equal(mockIapState.requestPurchaseCalls.length, 1);
  const payload = mockIapState.requestPurchaseCalls[0];
  assert.equal(payload.type, "subs");
  assert.equal(payload.request.apple.sku, "com.dragoncorp.pro.annual");
  assert.equal(payload.request.apple.andDangerouslyFinishTransactionAutomatically, false);
  assert.equal(payload.request.google, undefined, "iOS não pode montar requisição Google");
  assert.ok(!JSON.stringify(payload).includes("offerToken"), "iOS não pode enviar offerToken");

  assert.equal(result.status, "PURCHASED");
  assert.equal(result.platform, "apple");
  assert.equal(result.productId, "com.dragoncorp.pro.annual");
  assert.match(result.transactionId, /^tx-apple-/);
  assert.match(result.originalTransactionId, /^orig-apple-/);
  assert.equal(result.transactionReceipt, "fake-apple-receipt-jws");
  assert.equal(totalRevenueCatCalls(), rcBefore, "nenhuma função RevenueCat pode ser chamada");
});

test("4. Guideline 2.1(b): Mapeamento de Erros no iOS JAMAIS cita Google Play ou Google Play Console", () => {
  const { mapStoreBillingError } = billingConfig;

  const devErrApple = mapStoreBillingError("DEVELOPER_ERROR", null, "apple");
  assert.ok(!devErrApple.userMessage.toLowerCase().includes("google play"), "userMessage não pode citar Google Play no iOS");
  assert.ok(!devErrApple.userMessage.toLowerCase().includes("play console"), "userMessage não pode citar Play Console no iOS");
  assert.ok(devErrApple.userMessage.includes("App Store"), "userMessage deve referenciar App Store no iOS");

  const unavailApple = mapStoreBillingError("STORE_UNAVAILABLE", null, "apple");
  assert.ok(!unavailApple.userMessage.toLowerCase().includes("google play"));
  assert.ok(unavailApple.userMessage.includes("App Store"));

  const netErrApple = mapStoreBillingError("NETWORK_ERROR", null, "apple");
  assert.ok(!netErrApple.userMessage.toLowerCase().includes("google play"));
  assert.ok(netErrApple.userMessage.includes("App Store"));

  const itemUnavailApple = mapStoreBillingError("ITEM_UNAVAILABLE", null, "apple");
  assert.ok(!itemUnavailApple.userMessage.toLowerCase().includes("google play"));
  assert.ok(itemUnavailApple.userMessage.includes("App Store"));
});

test("5. Guideline 2.3.10: Verificação de Metadados e Ausência de 'Google Play' nos textos de iOS", () => {
  const subscriptionScreen = fs.readFileSync(path.join(root, "app", "subscription.tsx"), "utf-8");
  const paywallModal = fs.readFileSync(path.join(root, "components", "PaywallModal.tsx"), "utf-8");
  const deleteAccount = fs.readFileSync(path.join(root, "app", "delete-account.tsx"), "utf-8");
  const termsOfUse = fs.readFileSync(path.join(root, "app", "terms-of-use.tsx"), "utf-8");
  const privacyPolicy = fs.readFileSync(path.join(root, "app", "privacy-policy.tsx"), "utf-8");

  // No rodapé da tela de assinatura, deve existir condicional de plataforma
  assert.ok(
    subscriptionScreen.includes('Platform.OS === "ios"'),
    "app/subscription.tsx deve condicionar textos de loja por plataforma"
  );
  assert.ok(
    subscriptionScreen.includes("Pagamento 100% seguro via App Store"),
    "app/subscription.tsx deve exibir texto puro de App Store no iOS"
  );

  // No PaywallModal, não deve haver 'App Store ou Google Play' hardcoded
  assert.ok(
    !paywallModal.includes("App Store ou Google Play"),
    "components/PaywallModal.tsx não deve conter texto estático 'App Store ou Google Play'"
  );

  // Em delete-account, terms-of-use e privacy-policy
  assert.ok(
    !deleteAccount.includes("Assinaturas Apple / Google Play"),
    "delete-account não deve conter 'Assinaturas Apple / Google Play' estático"
  );
  assert.ok(
    !termsOfUse.includes("Guideline 3.1.2) & Google Play"),
    "terms-of-use não deve exibir 'Guideline 3.1.2) & Google Play' incondicionalmente"
  );
});

test("6. Suporte a iPad Air e Tablets: app.json e responsividade de tela", () => {
  const appJson = JSON.parse(fs.readFileSync(path.join(root, "app.json"), "utf-8"));
  assert.equal(appJson.expo.ios.supportsTablet, true, "app.json deve habilitar supportsTablet");

  const subScreen = fs.readFileSync(path.join(root, "app", "subscription.tsx"), "utf-8");
  assert.ok(subScreen.includes("maxWidth: 680"), "app/subscription.tsx deve limitar largura máxima para iPad");
  assert.ok(subScreen.includes('alignSelf: "center"'), "app/subscription.tsx deve centralizar conteúdo no iPad");
});

test("7. Restauração Apple usa getAvailablePurchases do StoreKit e só libera PRO para produto oficial validado", async () => {
  resetIapAndStorage();
  setServerSession("trainer-restored");
  const rcBefore = totalRevenueCatCalls();
  const officialSkus = nativeBilling.getSubscriptionSkus();
  const backend = fakeBackend({ verify: (body) => (officialSkus.includes(body.productId) ? "ok" : 400) });
  mockIapState.purchases = [
    { productId: "com.outro.app.premium", transactionId: "tx-foreign", purchaseState: "purchased" },
    { productId: "com.dragoncorp.pro.annual", transactionId: "tx-restore", originalTransactionIdentifierIOS: "orig-restore",
      transactionReceipt: "jws-restore", purchaseState: "purchased" },
    { productId: "com.dragoncorp.pro.monthly", transactionId: "tx-pending-restore", purchaseState: "pending" },
  ];

  await inProduction(async () => {
    global.fetch = backend.fetchImpl;
    const result = await subService.restorePurchases("trainer-restored");
    assert.equal(mockIapState.getAvailablePurchasesCalls, 1);
    assert.equal(result.restored, true);
    assert.equal(result.subscription.plan, "PRO");
    assert.equal(result.subscription.provider, "apple");
    assert.equal(result.subscription.productId, "com.dragoncorp.pro.annual");
    assert.equal(result.subscription.originalTransactionId, "orig-restore");
    // Compra "pending" e produtos não oficiais são filtrados antes da validação.
    const verified = backend.verifyCalls().map((c) => c.body.transactionId);
    assert.deepEqual(verified.sort(), ["tx-restore"]);
    assert.equal(backend.verifyCalls().find((c) => c.body.transactionId === "tx-restore").body.receiptData, "jws-restore");

    // Só um produto não oficial disponível: nem chega ao servidor e nada é liberado.
    global.__appleBillingStorage.delete("@dragoncorp/subscriptions_v1");
    const verifyBefore = backend.verifyCalls().length;
    mockIapState.purchases = [{ productId: "com.outro.app.premium", transactionId: "tx-foreign-2", purchaseState: "purchased" }];
    const foreign = await subService.restorePurchases("trainer-foreign");
    assert.equal(foreign.restored, false);
    assert.equal(backend.verifyCalls().length, verifyBefore);
    assert.equal((await subService.getSubscriptionForUser("trainer-foreign")).plan, "FREE");

    // Mesmo offline (contingência), um SKU não oficial nunca libera PRO.
    global.fetch = async () => { throw new TypeError("Network request failed"); };
    await assert.rejects(
      subService.validateServerSidePurchase({ userId: "trainer-foreign", platform: "apple", productId: "com.outro.app.premium_annual", transactionId: "tx-foreign-3" }),
      /não reconhecido/,
    );
    assert.equal((await subService.getSubscriptionForUser("trainer-foreign")).plan, "FREE");
  });
  assert.equal(totalRevenueCatCalls(), rcBefore, "restauração não pode delegar ao RevenueCat");
});

test("8. Não-regressão Android: Fluxo Google Play permanece intacto", () => {
  const { OFFICIAL_STORE_PRODUCTS } = billingConfig;
  assert.equal(OFFICIAL_STORE_PRODUCTS.monthly.googleProductId, "dragoncorp_pro_monthly");
  assert.equal(OFFICIAL_STORE_PRODUCTS.annual.googleProductId, "dragoncorp_pro_annual");

  const { mapStoreBillingError } = billingConfig;
  const devErrGoogle = mapStoreBillingError("DEVELOPER_ERROR", null, "google");
  assert.ok(devErrGoogle.userMessage.includes("Play Console"), "Mensagem do Google Play Console deve ser mantida para Android");
});

test("9. Falha de rede na validação: PRO provisório local + fila; reabrir o app reconcilia com o servidor", async () => {
  resetIapAndStorage();
  setServerSession("trainer-remote");
  await inProduction(async () => {
    // Backend inacessível (DNS/rede): contingência provisória ativa PRO local e enfileira a transação.
    global.fetch = async (url) => {
      if (url.endsWith("/subscription")) return jsonResponse(200, { isPro: false, status: "free" });
      throw new TypeError("Network request failed");
    };
    const outcome = await subService.purchaseSubscriptionFlow({ userId: "trainer-remote", productId: "com.dragoncorp.pro.monthly" });
    assert.equal(outcome.status, "PURCHASED");
    assert.equal((await subService.getSubscriptionForUser("trainer-remote")).plan, "PRO");
    const queue = pendingQueue();
    assert.equal(queue.length, 1);
    assert.equal(queue[0].userId, "trainer-remote");
    assert.equal(queue[0].platform, "apple");

    // No relançamento o servidor (autoridade) recusa a transação e informa que não há PRO: acesso revogado.
    const backend = fakeBackend({ verify: () => 400, isPro: false });
    global.fetch = backend.fetchImpl;
    const synced = await subService.syncUserSubscriptionOnLaunch("trainer-remote");
    assert.equal(backend.verifyCalls().length, 1, "fila pendente é reenviada ao servidor no launch");
    assert.equal(synced.plan, "FREE");
    assert.equal((await subService.getSubscriptionForUser("trainer-remote")).plan, "FREE");

    // Servidor confirma: fila esvazia e o PRO vem do servidor.
    const okBackend = fakeBackend({ verify: () => "ok", isPro: true });
    global.fetch = okBackend.fetchImpl;
    const confirmed = await subService.syncUserSubscriptionOnLaunch("trainer-remote");
    assert.equal(confirmed.plan, "PRO");
    assert.equal(pendingQueue().length, 0);
  });
});

test("10. Rejeição 4xx do servidor não ativa PRO e transação de outra conta não é aceita", async () => {
  resetIapAndStorage();
  setServerSession("trainer-rejected");
  await inProduction(async () => {
    for (const status of [400, 403, 409, 401]) {
      global.__appleBillingStorage.delete("@dragoncorp/subscriptions_v1");
      const backend = fakeBackend({ verify: () => status, isPro: false });
      global.fetch = backend.fetchImpl;
      await assert.rejects(
        subService.purchaseSubscriptionFlow({ userId: "trainer-rejected", productId: "com.dragoncorp.pro.annual" }),
        status === 401 ? /sessão expirou/ : /rejeitado/
      );
      assert.equal(backend.verifyCalls().length, 1);
      assert.equal((await subService.getSubscriptionForUser("trainer-rejected")).plan, "FREE", `HTTP ${status} não pode liberar PRO`);
      assert.equal(pendingQueue().length, 0, `HTTP ${status} não pode cair na fila de contingência`);
    }

    // Transação validada para a conta A não pode ser reutilizada pela conta B (nem em contingência offline).
    global.fetch = fakeBackend({ verify: () => "ok" }).fetchImpl;
    const owner = await subService.validateServerSidePurchase({
      userId: "trainer-owner", platform: "apple", productId: "com.dragoncorp.pro.annual",
      transactionId: "tx-shared", purchaseToken: "jws-shared",
    });
    assert.equal(owner.subscription.plan, "PRO");
    global.fetch = async () => { throw new TypeError("Network request failed"); };
    await assert.rejects(
      subService.validateServerSidePurchase({
        userId: "trainer-other", platform: "apple", productId: "com.dragoncorp.pro.annual",
        transactionId: "tx-shared", purchaseToken: "jws-shared",
      }),
      /vinculad[oa] a outra conta/
    );
    assert.equal((await subService.getSubscriptionForUser("trainer-other")).plan, "FREE");
  });
});

test("11. Conta local compra pela StoreKit e ativa PRO com validação on-device (sem login de servidor)", async () => {
  resetIapAndStorage();
  global.__appleBillingStorage.set("@dragoncorp/auth-session/v1", JSON.stringify({accessToken: "access-local", user: {id: "local", role: "TRAINER"}}));
  await inProduction(async () => {
    const backend = fakeBackend({ verify: () => 401 });
    global.fetch = backend.fetchImpl;
    const result = await subService.purchaseSubscriptionFlow({ userId: "local", productId: "com.dragoncorp.pro.monthly" });
    assert.equal(mockIapState.requestPurchaseCalls.length, 1);
    assert.equal(backend.verifyCalls().length, 0, "conta local não envia token falso ao servidor");
    assert.equal(result.status, "PURCHASED");
    assert.equal(result.subscription.plan, "PRO");
  });
});

test("12. Compra confirmada com backend 5xx: uma única cobrança, PRO provisório e transação na fila", async () => {
  resetIapAndStorage();
  setServerSession("trainer-pending");
  await inProduction(async () => {
    const backend = fakeBackend({ verify: () => 503, isPro: false });
    global.fetch = backend.fetchImpl;
    const result = await subService.purchaseSubscriptionFlow({ userId: "trainer-pending", productId: "com.dragoncorp.pro.annual" });
    assert.equal(mockIapState.requestPurchaseCalls.length, 1, "não pode haver nova cobrança na StoreKit");
    assert.equal(backend.verifyCalls().length, 1);
    assert.equal(result.status, "PURCHASED");
    assert.equal(result.subscription.plan, "PRO");
    assert.equal(result.subscription.provider, "apple");
    const queue = pendingQueue();
    assert.equal(queue.length, 1);
    assert.equal(queue[0].transactionId, result.subscription.transactionId);
    assert.equal(queue[0].receiptData, "fake-apple-receipt-jws");
  });
});

test("13. Cancelamento do usuário e pagamento pendente (StoreKit) não ativam assinatura", async () => {
  resetIapAndStorage();
  setServerSession("trainer-cancel");
  await inProduction(async () => {
    const backend = fakeBackend({ verify: () => "ok" });
    global.fetch = backend.fetchImpl;

    mockIapState.requestPurchaseHook = async (_payload, _onUpdate, onError) => {
      setTimeout(() => onError({ code: "user-cancelled", message: "User cancelled" }), 5);
    };
    assert.equal((await nativeBilling.launchStoreCheckout({ sku: "com.dragoncorp.pro.annual" })).status, "CANCELLED");
    const cancelled = await subService.purchaseSubscriptionFlow({ userId: "trainer-cancel", productId: "com.dragoncorp.pro.annual" });
    assert.equal(cancelled.status, "CANCELLED");
    assert.equal(cancelled.success, false);

    mockIapState.requestPurchaseHook = async () => { throw { code: "E_USER_CANCELLED" }; };
    assert.equal((await nativeBilling.launchStoreCheckout({ sku: "com.dragoncorp.pro.annual" })).status, "CANCELLED");

    mockIapState.requestPurchaseHook = async (payload, onUpdate) => {
      setTimeout(() => onUpdate({ productId: payload.request.apple.sku, transactionId: "tx-ask-to-buy", purchaseState: "pending" }), 5);
    };
    assert.equal((await nativeBilling.launchStoreCheckout({ sku: "com.dragoncorp.pro.annual" })).status, "PENDING");
    const pending = await subService.purchaseSubscriptionFlow({ userId: "trainer-cancel", productId: "com.dragoncorp.pro.annual" });
    assert.equal(pending.status, "PENDING");
    assert.equal(pending.success, false);

    assert.equal(backend.verifyCalls().length, 0, "nada deve ser enviado para validação");
    assert.equal((await subService.getSubscriptionForUser("trainer-cancel")).plan, "FREE");
    assert.equal(pendingQueue().length, 0);
  });
});

test("14. Sem sessão autenticada não abre o checkout StoreKit", async () => {
  resetIapAndStorage();
  await inProduction(async () => {
    await assert.rejects(
      subService.purchaseSubscriptionFlow({ userId: "trainer-logged-out", productId: "com.dragoncorp.pro.annual" }),
      /Entre na sua conta/
    );
    assert.equal(mockIapState.requestPurchaseCalls.length, 0);
    assert.equal((await subService.getSubscriptionForUser("trainer-logged-out")).plan, "FREE");
  });
});

test("15. Catálogo iOS mostra preços localizados da StoreKit (expo-iap) para os dois SKUs oficiais", async () => {
  resetIapAndStorage();
  const rcBefore = totalRevenueCatCalls();
  const products = await nativeBilling.fetchStoreSubscriptions();
  const byId = Object.fromEntries(products.map((p) => [p.productId, p]));
  assert.deepEqual(Object.keys(byId).sort(), ["com.dragoncorp.pro.annual", "com.dragoncorp.pro.monthly"]);
  assert.equal(byId["com.dragoncorp.pro.annual"].localizedPrice, "R$ 199,00");
  assert.equal(byId["com.dragoncorp.pro.annual"].billingPeriod, "annual");
  assert.equal(byId["com.dragoncorp.pro.annual"].price, 199);
  assert.equal(byId["com.dragoncorp.pro.monthly"].localizedPrice, "R$ 19,90/mês");
  assert.equal(byId["com.dragoncorp.pro.monthly"].billingPeriod, "monthly");
  assert.equal(byId["com.dragoncorp.pro.monthly"].currency, "BRL");
  for (const p of products) assert.equal(p.offerToken, undefined, "iOS não tem offerToken");
  assert.equal(totalRevenueCatCalls(), rcBefore);
});
