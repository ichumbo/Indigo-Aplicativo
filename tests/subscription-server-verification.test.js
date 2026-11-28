const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const Module = require("node:module");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");

const root = path.resolve(__dirname, "..");
const outDir = path.join(root, ".temp-billing-verification-test-build");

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

global.__billingTestStorage = new Map();
global.__enableServerVerifyTest = true;

fs.writeFileSync(
  path.join(outDir, "react-native-mock.js"),
  `
module.exports = {
  Platform: { OS: "android", select: (obj) => obj.android || obj.default },
  Alert: { alert: () => {} },
  Linking: { openURL: async () => {}, canOpenURL: async () => true },
};
`
);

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
  return originalResolve.call(this, request, parent, isMain, options);
};

fs.writeFileSync(
  path.join(outDir, "async-storage-mock.js"),
  `
module.exports = {
  __esModule: true,
  default: {
    getItem: async (key) => global.__billingTestStorage.get(key) ?? null,
    setItem: async (key, value) => { global.__billingTestStorage.set(key, value); },
    removeItem: async (key) => { global.__billingTestStorage.delete(key); },
    multiRemove: async (keys) => { keys.forEach((k) => global.__billingTestStorage.delete(k)); },
  },
};
`
);

fs.writeFileSync(
  path.join(outDir, "expo-iap-mock.js"),
  `
module.exports = {
  initConnection: async () => true,
  endConnection: async () => true,
  fetchProducts: async () => [],
  purchaseUpdatedListener: () => ({ remove: () => {} }),
  purchaseErrorListener: () => ({ remove: () => {} }),
  requestPurchase: async () => {},
  finishTransaction: async () => true,
  getAvailablePurchases: async () => [],
};
`
);

const subscriptionService = require(path.join(outDir, "services", "subscription-service.js"));

function setMockSession(token = "real-valid-jwt-token-from-server") {
  global.__billingTestStorage.set(
    "@dragoncorp/auth-session/v1",
    JSON.stringify({
      token,
      user: { id: "trainer-test-verify-1", email: "trainer@dragoncorp.com" },
    })
  );
}

test("CENÁRIO 1 — APROVAÇÃO: Servidor valida compra (200 OK) -> Plano PRO liberado com dados do servidor", async () => {
  global.__billingTestStorage.clear();
  setMockSession();

  const originalFetch = global.fetch;
  global.fetch = async (url, options) => {
    if (url.includes("/subscription/verify")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          subscription: {
            status: "active",
            environment: "production",
            expiresAt: new Date(Date.now() + 30 * 86400000).toISOString(),
            originalTransactionId: "GPA.1111-2222-3333",
          },
        }),
      };
    }
    return originalFetch(url, options);
  };

  try {
    const result = await subscriptionService.validateServerSidePurchase({
      userId: "trainer-test-verify-1",
      platform: "google",
      productId: "dragoncorp_pro_monthly",
      transactionId: "GPA.1111-2222-3333",
      purchaseToken: "valid-google-play-purchase-token",
    });

    assert.equal(result.success, true);
    assert.equal(result.subscription.plan, "PRO");
    assert.equal(result.subscription.status, "active");
    assert.equal(result.subscription.acknowledged, true);

    const sub = await subscriptionService.getSubscriptionForUser("trainer-test-verify-1");
    assert.equal(sub.plan, "PRO");
    assert.equal(sub.status, "active");
  } finally {
    global.fetch = originalFetch;
  }
});

test("CENÁRIO 2 — RECUSA (400 Bad Request / Comprovante Inválido): Servidor rejeita compra -> Erro lançado e Plano PRO NÃO liberado", async () => {
  global.__billingTestStorage.clear();
  setMockSession();

  // Inicia com plano FREE
  await subscriptionService.getSubscriptionForUser("trainer-test-verify-1");

  const originalFetch = global.fetch;
  global.fetch = async (url, options) => {
    if (url.includes("/subscription/verify")) {
      return {
        ok: false,
        status: 400,
        json: async () => ({
          message: "Comprovante de compra inválido ou token já utilizado por outro dispositivo.",
        }),
      };
    }
    return originalFetch(url, options);
  };

  try {
    await assert.rejects(
      async () => {
        await subscriptionService.validateServerSidePurchase({
          userId: "trainer-test-verify-1",
          platform: "google",
          productId: "dragoncorp_pro_monthly",
          transactionId: "GPA.FAKE-TOKEN",
          purchaseToken: "invalid-or-fake-purchase-token",
        });
      },
      /inválido ou token já utilizado/
    );

    // SEGURANÇA CRÍTICA: o usuário NÃO pode receber PRO localmente após recusa 400!
    const sub = await subscriptionService.getSubscriptionForUser("trainer-test-verify-1");
    assert.equal(sub.plan, "FREE");
    assert.equal(sub.status, "free");

    const ent = await subscriptionService.getEntitlementsForUser("trainer-test-verify-1", 1);
    assert.equal(ent.isPro, false);
  } finally {
    global.fetch = originalFetch;
  }
});

test("CENÁRIO 3 — SESSÃO EXPIRADA (401 Unauthorized): Servidor rejeita sessão -> Erro lançado e Plano PRO NÃO liberado", async () => {
  global.__billingTestStorage.clear();
  setMockSession();

  await subscriptionService.getSubscriptionForUser("trainer-test-verify-1");

  const originalFetch = global.fetch;
  global.fetch = async (url, options) => {
    if (url.includes("/subscription/verify")) {
      return {
        ok: false,
        status: 401,
        json: async () => ({ message: "Unauthenticated" }),
      };
    }
    return originalFetch(url, options);
  };

  try {
    await assert.rejects(
      async () => {
        await subscriptionService.validateServerSidePurchase({
          userId: "trainer-test-verify-1",
          platform: "google",
          productId: "dragoncorp_pro_monthly",
          transactionId: "GPA.401-TOKEN",
          purchaseToken: "token-with-expired-session",
        });
      },
      /Sua sessão expirou/
    );

    const sub = await subscriptionService.getSubscriptionForUser("trainer-test-verify-1");
    assert.equal(sub.plan, "FREE");
    assert.equal(sub.status, "free");
  } finally {
    global.fetch = originalFetch;
  }
});

test("CENÁRIO 4 — RECUSA (422 Unprocessable): Servidor rejeita parâmetros -> Erro lançado e Plano PRO NÃO liberado", async () => {
  global.__billingTestStorage.clear();
  setMockSession();

  await subscriptionService.getSubscriptionForUser("trainer-test-verify-1");

  const originalFetch = global.fetch;
  global.fetch = async (url, options) => {
    if (url.includes("/subscription/verify")) {
      return {
        ok: false,
        status: 422,
        json: async () => ({ message: "Produto divergente da oferta oficial." }),
      };
    }
    return originalFetch(url, options);
  };

  try {
    await assert.rejects(
      async () => {
        await subscriptionService.validateServerSidePurchase({
          userId: "trainer-test-verify-1",
          platform: "google",
          productId: "invalid_product_id",
          transactionId: "GPA.422-TOKEN",
          purchaseToken: "token-with-bad-product",
        });
      },
      /Produto divergente/
    );

    const sub = await subscriptionService.getSubscriptionForUser("trainer-test-verify-1");
    assert.equal(sub.plan, "FREE");
    assert.equal(sub.status, "free");
  } finally {
    global.fetch = originalFetch;
  }
});

test("CENÁRIO 5 — FALHA DE COMUNICAÇÃO (500 Server Error / Rede Offline): Enfileira para revalidação no backend", async () => {
  global.__billingTestStorage.clear();
  setMockSession();

  const originalFetch = global.fetch;
  global.fetch = async (url, options) => {
    if (url.includes("/subscription/verify")) {
      return {
        ok: false,
        status: 500,
        json: async () => ({ message: "Internal server error" }),
      };
    }
    return originalFetch(url, options);
  };

  try {
    const result = await subscriptionService.validateServerSidePurchase({
      userId: "trainer-test-verify-1",
      platform: "google",
      productId: "dragoncorp_pro_monthly",
      transactionId: "GPA.500-RETRY-TXN",
      purchaseToken: "token-to-queue-for-retry",
    });

    // Concedeu contingência local provisória com a transação enfileirada para revalidação
    assert.equal(result.success, true);

    // Confirma que foi enfileirada no STORAGE_KEY_PENDING_TXNS
    const pendingJson = global.__billingTestStorage.get("@dragoncorp/pending_transactions_v1");
    assert.ok(pendingJson, "A transação deve ser gravada na fila de pendências");
    const pendingList = JSON.parse(pendingJson);
    assert.ok(pendingList.some((p) => p.transactionId === "GPA.500-RETRY-TXN"));
  } finally {
    global.fetch = originalFetch;
  }
});
