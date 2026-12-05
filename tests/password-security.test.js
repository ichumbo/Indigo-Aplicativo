const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const Module = require("node:module");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const root = process.cwd();
const outDir = path.join(os.tmpdir(), "dragoncorp-password-security-tests");
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const tsconfigPath = path.join(outDir, "tsconfig.json");
fs.writeFileSync(tsconfigPath, JSON.stringify({
  compilerOptions: {
    target: "ES2020",
    module: "commonjs",
    moduleResolution: "node",
    skipLibCheck: true,
    outDir,
    baseUrl: root,
    paths: {
      "@/*": ["./*"],
    },
  },
  files: [path.join(root, "services", "auth-store.ts")],
}, null, 2));

execFileSync(process.platform === "win32" ? "npx.cmd" : "npx", ["tsc", "-p", tsconfigPath], {
  cwd: root,
  stdio: "inherit",
});

process.env.NODE_PATH = path.join(root, "node_modules");
Module._initPaths();

const memory = new Map();
const originalResolve = Module._resolveFilename;
Module._resolveFilename = function resolveFilename(request, parent, isMain, options) {
  if (request === "@react-native-async-storage/async-storage") {
    return path.join(outDir, "async-storage-mock.js");
  }
  if (request.startsWith("@/services/")) {
    return path.join(outDir, `${request.replace("@/services/", "")}.js`);
  }
  return originalResolve.call(this, request, parent, isMain, options);
};

fs.writeFileSync(path.join(outDir, "async-storage-mock.js"), `
module.exports = {
  __esModule: true,
  default: {
    getItem: async (key) => global.__authStorage.get(key) ?? null,
    setItem: async (key, value) => { global.__authStorage.set(key, value); },
    removeItem: async (key) => { global.__authStorage.delete(key); },
    multiRemove: async (keys) => { keys.forEach((key) => global.__authStorage.delete(key)); },
  },
};
`);
global.__authStorage = memory;

const compiledPath = [
  path.join(outDir, "auth-store.js"),
  path.join(outDir, "services", "auth-store.js"),
].find((candidate) => fs.existsSync(candidate));

if (!compiledPath) throw new Error("Compiled auth-store.js not found.");

const {
  authorizeAccess,
  canAccessRoute,
  getHomeRouteForRole,
  getCurrentSession,
  hasRolePermission,
  normalizeRoutePath,
  resetAuthStoreForTests,
  signInWithCredentials,
  signOut,
  hashPassword,
  verifyPassword,
  needsPasswordRehash,
} = require(compiledPath);
const nodeCrypto = require("node:crypto");
const passwordCrypto = require(path.join(path.dirname(compiledPath), "password-crypto.js"));
const AUTH_STORAGE_KEY = "@dragoncorp/auth-store/v1";

function legacyWeakHash(password, salt) {
  let val = 0;
  const combined = password + ":" + salt;
  for (let i = 0; i < combined.length; i++) {
    val = (val << 5) - val + combined.charCodeAt(i);
    val |= 0;
  }
  return "sha256_" + Math.abs(val).toString(16) + "_" + salt.slice(0, 8);
}

async function patchStoredUser(email, patch) {
  const state = JSON.parse(global.__authStorage.get(AUTH_STORAGE_KEY));
  const user = Object.values(state.users).find((item) => item.email === email);
  Object.assign(user, patch);
  global.__authStorage.set(AUTH_STORAGE_KEY, JSON.stringify(state));
  return user.id;
}

function readStoredUser(id) {
  return JSON.parse(global.__authStorage.get(AUTH_STORAGE_KEY)).users[id];
}


test("PBKDF2 em JS puro e identico ao crypto.pbkdf2Sync do Node", () => {
  const cases = [["123456", "abc", 1], ["Senha#2026 com acentuação 😀", "0123456789abcdef", 1000], ["k".repeat(80), "s", 3]];
  for (const [password, salt, iterations] of cases) {
    assert.equal(
      passwordCrypto.pbkdf2Sha256Hex(password, salt, iterations),
      nodeCrypto.pbkdf2Sync(password, salt, iterations, 32, "sha256").toString("hex"),
    );
  }
});

test("hash atual usa PBKDF2 versionado, salt aleatorio de 128 bits e verifica corretamente", () => {
  const { hash, salt } = hashPassword("Forte@2026");
  assert.match(hash, /^pbkdf2\$5000\$[0-9a-f]{64}$/);
  assert.match(salt, /^[0-9a-f]{32}$/);
  assert.equal(verifyPassword("Forte@2026", hash, salt), true);
  assert.equal(verifyPassword("forte@2026", hash, salt), false);
  assert.equal(needsPasswordRehash(hash), false);
});

test("hashes legados continuam validos e sao marcados para migracao", () => {
  const salt = "legacysalt123";
  const weak = legacyWeakHash("Antiga#1", salt);
  assert.equal(verifyPassword("Antiga#1", weak, salt), true);
  assert.equal(verifyPassword("Errada#1", weak, salt), false);
  assert.equal(needsPasswordRehash(weak), true);

  const nodeLegacy = nodeCrypto.pbkdf2Sync("Antiga#1", salt, 1000, 32, "sha256").toString("hex");
  assert.equal(verifyPassword("Antiga#1", nodeLegacy, salt), true);
  assert.equal(needsPasswordRehash(nodeLegacy), true);
});

test("login com hash fraco legado migra para PBKDF2 sem trocar a senha", async () => {
  await resetAuthStoreForTests();
  const salt = "migrasalt0001";
  const id = await patchStoredUser("treinador@dragoncorp.app", {
    password: undefined,
    passwordHash: legacyWeakHash("NovaSenha#9", salt),
    passwordSalt: salt,
  });
  await signInWithCredentials("treinador@dragoncorp.app", "NovaSenha#9");
  const stored = readStoredUser(id);
  assert.match(stored.passwordHash, /^pbkdf2\$5000\$/);
  assert.equal(verifyPassword("NovaSenha#9", stored.passwordHash, stored.passwordSalt), true);
  await signOut();
  await signInWithCredentials("treinador@dragoncorp.app", "NovaSenha#9");
});

test("senhas mestras 'admin'/'123456' nao abrem contas com senha propria", async () => {
  await resetAuthStoreForTests();
  await patchStoredUser("treinador@dragoncorp.app", { password: "SenhaPropria#1", passwordHash: undefined, passwordSalt: undefined });
  await assert.rejects(signInWithCredentials("treinador@dragoncorp.app", "admin"), /Credenciais invalidas/);
  await assert.rejects(signInWithCredentials("treinador@dragoncorp.app", "123456"), /Credenciais invalidas/);
  const session = await signInWithCredentials("treinador@dragoncorp.app", "SenhaPropria#1");
  assert.equal(session.user.role, "TRAINER");
});

test("conta sem nenhuma senha cadastrada nunca autentica", async () => {
  await resetAuthStoreForTests();
  await patchStoredUser("treinador@dragoncorp.app", { password: undefined, passwordHash: undefined, passwordSalt: undefined });
  await assert.rejects(signInWithCredentials("treinador@dragoncorp.app", "admin"), /Credenciais invalidas/);
  await assert.rejects(signInWithCredentials("treinador@dragoncorp.app", ""), /./);
});
