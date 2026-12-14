const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const root = process.cwd();
const outDir = path.join(os.tmpdir(), "dragoncorp-branding-sync-tests");
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
const tsconfigPath = path.join(outDir, "tsconfig.json");
fs.writeFileSync(tsconfigPath, JSON.stringify({
  compilerOptions: { target: "ES2020", module: "commonjs", moduleResolution: "node", skipLibCheck: true, lib: ["ES2020", "DOM"], outDir },
  files: [path.join(root, "services", "trainer-branding-sync.ts")],
}));
execFileSync(process.platform === "win32" ? "npx.cmd" : "npx", ["tsc", "-p", tsconfigPath], { cwd: root, stdio: "pipe" });
const sync = require(path.join(outDir, "trainer-branding-sync.js"));

const fallback = { trainerId: "t1", businessName: "DragonCorp", primaryColor: "#D90000", customLogoUrl: null, tagline: "", updatedAt: "2020-01-01T00:00:00.000Z" };

test("valida e normaliza HEX", () => {
  assert.equal(sync.isValidBrandHex("#2563EB"), true);
  assert.equal(sync.isValidBrandHex("2563eb"), true);
  assert.equal(sync.isValidBrandHex("#abc"), true);
  for (const bad of ["", "#12", "#GGGGGG", "red", "#1234567", "url(javascript:x)", null, undefined]) {
    assert.equal(sync.isValidBrandHex(bad), false, String(bad));
  }
  assert.equal(sync.normalizeBrandHex("abc"), "#AABBCC");
  assert.equal(sync.normalizeBrandHex("#2563eb"), "#2563EB");
  assert.equal(sync.normalizeBrandHex("xyz"), null);
});

test("aviso de contraste para cores claras", () => {
  assert.equal(sync.getContrastWarning("#D90000"), null);
  assert.equal(sync.getContrastWarning("#2563EB"), null);
  assert.match(sync.getContrastWarning("#FDE047"), /clara demais/);
  assert.match(sync.getContrastWarning("#FFFFFF"), /clara demais/);
  assert.match(sync.getContrastWarning("zzz"), /inválido/);
  assert.ok(sync.contrastWithWhite("#000000") > 20);
});

test("merge: offline mantém cache, sem cache cai no padrão", () => {
  const cache = { ...fallback, primaryColor: "#10B981", updatedAt: "2026-01-01T00:00:00.000Z" };
  assert.deepEqual(sync.mergeBranding(cache, null, fallback), { branding: cache, source: "cache" });
  assert.deepEqual(sync.mergeBranding(null, null, fallback), { branding: fallback, source: "default" });
});

test("merge: remoto mais novo vence; HEX inválido é ignorado; cache mais novo é mantido", () => {
  const cache = { ...fallback, primaryColor: "#10B981", updatedAt: "2026-01-01T00:00:00.000Z" };
  const remote = { trainerId: "t1", businessName: "Studio X", primaryColor: "#2563eb", logoUrl: "file:///local.png", updatedAt: "2026-02-01T00:00:00.000Z" };
  const r = sync.mergeBranding(cache, remote, fallback);
  assert.equal(r.source, "remote");
  assert.equal(r.branding.primaryColor, "#2563EB");
  assert.equal(r.branding.businessName, "Studio X");
  assert.equal(r.branding.customLogoUrl, null, "logo local não vale para outro aparelho");
  assert.equal(sync.mergeBranding(cache, { ...remote, primaryColor: "javascript:" }, fallback).source, "cache");
  assert.equal(sync.mergeBranding(cache, { ...remote, updatedAt: "2025-01-01T00:00:00.000Z" }, fallback).source, "cache");
  assert.equal(sync.mergeBranding(null, remote, fallback).branding.primaryColor, "#2563EB");
});

test("fetch/push: falha de rede ou 404 não quebra", async () => {
  const orig = global.fetch;
  try {
    global.fetch = async () => { throw new Error("offline"); };
    assert.equal(await sync.fetchRemoteBranding("t1", { baseUrl: "http://x" }), null);
    global.fetch = async () => ({ ok: false, status: 404 });
    assert.equal(await sync.fetchRemoteBranding("t1", { baseUrl: "http://x" }), null);
    let seen;
    global.fetch = async (url, init) => { seen = { url, init }; return { ok: true, json: async () => ({ data: { primaryColor: "#2563EB", updatedAt: "2026-02-01T00:00:00.000Z" } }) }; };
    const got = await sync.fetchRemoteBranding("t 1", { baseUrl: "http://x", accessToken: "tk" });
    assert.equal(got.primaryColor, "#2563EB");
    assert.equal(got.trainerId, "t 1");
    assert.equal(seen.url, "http://x/trainers/t%201/branding");
    assert.equal(await sync.pushRemoteBranding(sync.toRemotePayload(fallback), { baseUrl: "http://x" }), false, "sem token não envia");
    assert.equal(await sync.pushRemoteBranding(sync.toRemotePayload(fallback), { baseUrl: "http://x", accessToken: "tk" }), true);
    assert.equal(seen.init.method, "PUT");
  } finally {
    global.fetch = orig;
  }
});
