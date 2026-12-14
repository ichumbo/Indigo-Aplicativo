const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const Module = require("node:module");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const root = process.cwd();
const outDir = path.join(os.tmpdir(), "dragoncorp-branding-remote-tests");
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const tsconfigPath = path.join(outDir, "tsconfig.json");
fs.writeFileSync(
  tsconfigPath,
  JSON.stringify({
    compilerOptions: {
      target: "ES2020",
      module: "commonjs",
      moduleResolution: "node",
      skipLibCheck: true,
      outDir,
      baseUrl: root,
      paths: { "@/*": ["./*"] },
    },
    files: [path.join(root, "services", "trainer-branding-store.ts")],
  })
);

execFileSync(process.platform === "win32" ? "npx.cmd" : "npx", ["tsc", "-p", tsconfigPath], {
  cwd: root,
  stdio: "inherit",
});

const compiledPath = [
  path.join(outDir, "trainer-branding-store.js"),
  path.join(outDir, "services", "trainer-branding-store.js"),
].find((c) => fs.existsSync(c));
if (!compiledPath) throw new Error("Compiled trainer-branding-store.js not found.");

const storage = new Map();
const mockAsyncStorage = {
  getItem: async (key) => storage.get(key) ?? null,
  setItem: async (key, val) => storage.set(key, String(val)),
  removeItem: async (key) => storage.delete(key),
};
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "@react-native-async-storage/async-storage") {
    return { default: mockAsyncStorage, ...mockAsyncStorage };
  }
  return originalLoad.call(this, request, parent, isMain);
};

const SESSION_KEY = "@dragoncorp/auth-session/v1";
const BRAND_KEY = "@dragoncorp/trainer_branding_v1:";
const PENDING_KEY = "@dragoncorp/trainer_branding_pending_sync_v1";
const calls = [];
let fetchImpl = async () => {
  throw new Error("network down");
};
global.fetch = async (url, init = {}) => {
  calls.push({ url: String(url), init });
  return fetchImpl(String(url), init);
};
const jsonResponse = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

const store = require(compiledPath);
const originalWarn = console.warn;
console.warn = () => {};

function login(user = { id: "tr-retry", role: "TRAINER" }) {
  storage.set(SESSION_KEY, JSON.stringify({ token: "test-sanctum-token", user }));
}

test.beforeEach(() => {
  storage.clear();
  calls.length = 0;
  fetchImpl = async () => {
    throw new Error("network down");
  };
});

test.after(() => {
  console.warn = originalWarn;
});

test("salva local mesmo com servidor fora e marca envio pendente", async () => {
  login();
  const saved = await store.saveTrainerBranding({ primaryColor: "#2563EB", businessName: "Studio X" }, "tr-offline");
  assert.equal(saved.primaryColor, "#2563EB");
  const cached = JSON.parse(storage.get(`${BRAND_KEY}tr-offline`));
  assert.equal(cached.businessName, "Studio X");
  assert.ok(calls.some((c) => c.url.endsWith("/branding") && c.init.method === "PUT"));
  assert.deepEqual(JSON.parse(storage.get(PENDING_KEY)), ["tr-offline"]);
});

test("envia payload correto e reenvia pendente quando a rede volta", async () => {
  login();
  await store.saveTrainerBranding({ primaryColor: "#10B981", tagline: "Forca", customLogoUrl: "data:image/png;base64,AAA" }, "tr-retry");
  assert.deepEqual(JSON.parse(storage.get(PENDING_KEY)), ["tr-retry"]);

  fetchImpl = async (url) =>
    url.endsWith("/branding/logo")
      ? jsonResponse(200, { branding: { logoUrl: "https://api.example.com/storage/branding/x.webp" } })
      : jsonResponse(200, { message: "ok" });
  await store.retryPendingTrainerBrandingSync();
  const put = calls.filter((c) => c.init.method === "PUT").pop();
  const body = JSON.parse(put.init.body);
  assert.equal(body.primaryColor, "#10B981");
  assert.equal(body.slogan, "Forca");
  assert.equal(body.logoUrl, "https://api.example.com/storage/branding/x.webp", "data URI sobe via multipart e o PUT leva a URL https");
  assert.equal(put.init.headers.Authorization, "Bearer test-sanctum-token");
  assert.deepEqual(JSON.parse(storage.get(PENDING_KEY)), []);
});

test("aluno recebe a marca do servidor e grava cache", async () => {
  login();
  fetchImpl = async (url) => {
    assert.ok(url.endsWith("/branding/tr-remote"));
    return jsonResponse(200, {
      branding: {
        trainerId: "tr-remote",
        primaryColor: "#ec4899",
        logoUrl: "https://cdn.example.com/logo.png",
        brandName: "Consultoria Rosa",
        slogan: "Foco",
        motivationalPhrase: "Bora!",
        updatedAt: new Date(Date.now() + 1000).toISOString(),
      },
    });
  };
  const branding = await store.getTrainerBranding("tr-remote");
  assert.equal(branding.primaryColor, "#EC4899");
  assert.equal(branding.businessName, "Consultoria Rosa");
  assert.equal(branding.customLogoUrl, "https://cdn.example.com/logo.png");
  assert.equal(branding.motivationalQuote, "Bora!");
  assert.equal(branding.isCustomBrandingEnabled, true);
  const cached = JSON.parse(storage.get(`${BRAND_KEY}tr-remote`));
  assert.equal(cached.businessName, "Consultoria Rosa");
});

test("offline usa o cache local", async () => {
  login();
  storage.set(
    `${BRAND_KEY}tr-cache`,
    JSON.stringify({ trainerId: "tr-cache", primaryColor: "#F59E0B", businessName: "Cache Fit", isCustomBrandingEnabled: true })
  );
  const branding = await store.getTrainerBranding("tr-cache");
  assert.ok(calls.some((c) => c.url.endsWith("/branding/tr-cache")));
  assert.equal(branding.primaryColor, "#F59E0B");
  assert.equal(branding.businessName, "Cache Fit");
});

test("sem sessao do backend nao chama a rede", async () => {
  const branding = await store.getTrainerBranding("tr-nosession");
  assert.equal(calls.length, 0);
  assert.equal(branding.trainerId, "tr-nosession");
});

test("403 do servidor nao quebra leitura nem deixa pendente", async () => {
  login();
  fetchImpl = async () => jsonResponse(403, { message: "negado" });
  const saved = await store.saveTrainerBranding({ primaryColor: "#8B5CF6" }, "tr-forbidden");
  assert.equal(saved.primaryColor, "#8B5CF6");
  assert.deepEqual(JSON.parse(storage.get(PENDING_KEY)), []);
});

test("nao reenvia marca pendente de outro personal no mesmo aparelho", async () => {
  login({ id: "tr-a", role: "TRAINER" });
  await store.saveTrainerBranding({ primaryColor: "#10B981" }, "tr-a");
  assert.deepEqual(JSON.parse(storage.get(PENDING_KEY)), ["tr-a"]);
  login({ id: "tr-b", role: "TRAINER" });
  calls.length = 0;
  fetchImpl = async (url) =>
    url.endsWith("/branding/logo")
      ? jsonResponse(200, { branding: { logoUrl: "https://api.example.com/storage/branding/x.webp" } })
      : jsonResponse(200, { message: "ok" });
  await store.retryPendingTrainerBrandingSync();
  assert.equal(calls.filter((c) => c.init.method === "PUT").length, 0);
});
