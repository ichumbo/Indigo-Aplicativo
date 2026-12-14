const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const Module = require("node:module");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const root = process.cwd();
const outDir = path.join(os.tmpdir(), "dragoncorp-branding-logo-upload-tests");
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
const tsconfigPath = path.join(outDir, "tsconfig.json");
fs.writeFileSync(
  tsconfigPath,
  JSON.stringify({
    compilerOptions: { target: "ES2020", module: "commonjs", moduleResolution: "node", skipLibCheck: true, outDir, baseUrl: root, paths: { "@/*": ["./*"] } },
    files: [path.join(root, "services", "trainer-branding-store.ts")],
  })
);
execFileSync(process.platform === "win32" ? "npx.cmd" : "npx", ["tsc", "-p", tsconfigPath], { cwd: root, stdio: "inherit" });
const compiledPath = [path.join(outDir, "trainer-branding-store.js"), path.join(outDir, "services", "trainer-branding-store.js")].find((c) => fs.existsSync(c));
if (!compiledPath) throw new Error("Compiled trainer-branding-store.js not found.");

const storage = new Map();
const mockAsyncStorage = {
  getItem: async (key) => storage.get(key) ?? null,
  setItem: async (key, val) => storage.set(key, String(val)),
  removeItem: async (key) => storage.delete(key),
};
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "@react-native-async-storage/async-storage") return { default: mockAsyncStorage, ...mockAsyncStorage };
  return originalLoad.call(this, request, parent, isMain);
};

const SESSION_KEY = "@dragoncorp/auth-session/v1";
const BRAND_KEY = "@dragoncorp/trainer_branding_v1:";
const PENDING_KEY = "@dragoncorp/trainer_branding_pending_sync_v1";
const LOCAL_LOGO = "file:///data/user/0/app/cache/ImagePicker/logo.png";
const REMOTE_LOGO = "https://api.example.com/storage/branding/abc.webp";
const calls = [];
let fetchImpl;
global.fetch = async (url, init = {}) => {
  calls.push({ url: String(url), init });
  return fetchImpl(String(url), init);
};
const jsonResponse = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const uploads = () => calls.filter((c) => c.url.endsWith("/branding/logo"));
const lastPutBody = () => JSON.parse(calls.filter((c) => c.init.method === "PUT").pop().init.body);

const store = require(compiledPath);
const originalWarn = console.warn;
console.warn = () => {};
test.after(() => (console.warn = originalWarn));

function login(role = "TRAINER", id = "tr-logo") {
  storage.set(SESSION_KEY, JSON.stringify({ token: "test-sanctum-token", user: { id, role } }));
}

test.beforeEach(() => {
  storage.clear();
  calls.length = 0;
  fetchImpl = async () => {
    throw new Error("network down");
  };
});

test("logo local sobe via multipart e vira https no cache e no PUT", async () => {
  login();
  fetchImpl = async (url) =>
    url.endsWith("/branding/logo")
      ? jsonResponse(200, { branding: { trainerId: "tr-logo", logoUrl: REMOTE_LOGO } })
      : jsonResponse(200, { message: "ok" });

  await store.saveTrainerBranding({ customLogoUrl: LOCAL_LOGO }, "tr-logo");

  const [upload] = uploads();
  assert.equal(upload.init.method, "POST");
  assert.equal(upload.init.headers.Authorization, "Bearer test-sanctum-token");
  assert.equal("Content-Type" in upload.init.headers, false, "multipart nao pode forcar Content-Type");
  assert.ok(upload.init.body instanceof FormData);
  assert.equal(lastPutBody().logoUrl, REMOTE_LOGO);
  assert.equal(JSON.parse(storage.get(`${BRAND_KEY}tr-logo`)).customLogoUrl, REMOTE_LOGO);
  assert.deepEqual(JSON.parse(storage.get(PENDING_KEY)), []);
});

test("falha de rede no upload mantem logo local e marca pendente; reenvio publica", async () => {
  login();
  fetchImpl = async (url) => {
    if (url.endsWith("/branding/logo")) throw new Error("network down");
    return jsonResponse(200, { message: "ok" });
  };
  await store.saveTrainerBranding({ customLogoUrl: LOCAL_LOGO, primaryColor: "#2563EB" }, "tr-logo");

  assert.equal(JSON.parse(storage.get(`${BRAND_KEY}tr-logo`)).customLogoUrl, LOCAL_LOGO);
  assert.equal("logoUrl" in lastPutBody(), false, "logo local nao vai no PUT nem apaga a remota");
  assert.equal(lastPutBody().primaryColor, "#2563EB", "demais campos publicam mesmo sem a logo");
  assert.deepEqual(JSON.parse(storage.get(PENDING_KEY)), ["tr-logo"]);

  fetchImpl = async (url) =>
    url.endsWith("/branding/logo") ? jsonResponse(200, { branding: { logoUrl: REMOTE_LOGO } }) : jsonResponse(200, {});
  await store.retryPendingTrainerBrandingSync();
  assert.equal(JSON.parse(storage.get(`${BRAND_KEY}tr-logo`)).customLogoUrl, REMOTE_LOGO);
  assert.deepEqual(JSON.parse(storage.get(PENDING_KEY)), []);
});

test("logo recusada pelo servidor (422) nao fica pendente em loop", async () => {
  login();
  fetchImpl = async (url) => (url.endsWith("/branding/logo") ? jsonResponse(422, {}) : jsonResponse(200, {}));
  await store.saveTrainerBranding({ customLogoUrl: LOCAL_LOGO }, "tr-logo");
  assert.equal(JSON.parse(storage.get(`${BRAND_KEY}tr-logo`)).customLogoUrl, LOCAL_LOGO);
  assert.deepEqual(JSON.parse(storage.get(PENDING_KEY)), []);
});

test("aluno nao tenta enviar logo", async () => {
  login("STUDENT", "student-x");
  fetchImpl = async () => jsonResponse(403, {});
  await store.saveTrainerBranding({ customLogoUrl: "data:image/png;base64,AAA" }, "student-x");
  assert.equal(uploads().length, 0);
});
