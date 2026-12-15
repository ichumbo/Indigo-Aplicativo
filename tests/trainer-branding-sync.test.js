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
  const remote = { trainerId: "t1", brandName: "Studio X", slogan: "Foco", primaryColor: "#2563eb", logoUrl: "file:///local.png", updatedAt: "2026-02-01T00:00:00.000Z" };
  const r = sync.mergeBranding(cache, remote, fallback);
  assert.equal(r.source, "remote");
  assert.equal(r.branding.primaryColor, "#2563EB");
  assert.equal(r.branding.businessName, "Studio X");
  assert.equal(r.branding.tagline, "Foco");
  assert.equal(r.branding.customLogoUrl, null, "logo local não vale para outro aparelho");
  assert.equal(sync.mergeBranding(cache, { ...remote, primaryColor: "javascript:" }, fallback).source, "cache");
  assert.equal(sync.mergeBranding(cache, { ...remote, updatedAt: "2025-01-01T00:00:00.000Z" }, fallback).source, "cache");
  assert.equal(sync.mergeBranding(null, remote, fallback).branding.primaryColor, "#2563EB");
});

test("payload do PUT segue o contrato do backend", () => {
  const p = sync.toRemotePayload({ ...fallback, primaryColor: "#2563eb", tagline: " Foco ", customLogoUrl: "https://cdn/x.webp" });
  assert.deepEqual(p, { primaryColor: "#2563EB", brandName: "DragonCorp", slogan: "Foco", logoUrl: "https://cdn/x.webp" });
  assert.equal(sync.toRemotePayload(fallback).logoUrl, null, "sem logo limpa");
  assert.equal("logoUrl" in sync.toRemotePayload({ ...fallback, customLogoUrl: "file:///l.png" }), false, "logo local não vai no PUT");
  assert.equal("trainerId" in p, false);
  assert.equal(sync.isServerAuthToken("access-abc"), false);
  assert.equal(sync.isServerAuthToken("1|sanctum"), true);
});

test("fetch/push/upload: rotas reais, Bearer só de servidor, falhas não quebram", async () => {
  const orig = global.fetch;
  const warn = console.warn;
  console.warn = () => {};
  const calls = [];
  try {
    global.fetch = async () => { throw new Error("offline"); };
    assert.equal(await sync.fetchRemoteBranding("t1", { baseUrl: "http://x", accessToken: "1|tk" }), null);
    global.fetch = async () => ({ ok: false, status: 403 });
    assert.equal(await sync.fetchRemoteBranding("t1", { baseUrl: "http://x", accessToken: "1|tk" }), null);
    global.fetch = async (url, init) => { calls.push({ url, init }); return { ok: true, status: 200, json: async () => ({ branding: { trainerId: "", primaryColor: "#2563EB", logoUrl: "https://cdn/l.webp", brandName: "S", slogan: null, updatedAt: "2026-02-01T00:00:00+00:00" } }) }; };
    assert.equal(await sync.fetchRemoteBranding("t1", { baseUrl: "http://x", accessToken: "access-local" }), null, "token local não chama backend");
    assert.equal(calls.length, 0);
    const got = await sync.fetchRemoteBranding("t 1", { baseUrl: "http://x", accessToken: "1|tk" });
    assert.equal(got.primaryColor, "#2563EB");
    assert.equal(got.trainerId, "t 1");
    assert.equal(calls[0].url, "http://x/branding/t%201");
    assert.equal(calls[0].init.headers.Authorization, "Bearer 1|tk");
    assert.equal(await sync.pushRemoteBranding(sync.toRemotePayload(fallback), { baseUrl: "http://x" }), null, "sem token não envia");
    const pushed = await sync.pushRemoteBranding(sync.toRemotePayload(fallback), { baseUrl: "http://x", accessToken: "1|tk" });
    assert.equal(pushed.logoUrl, "https://cdn/l.webp");
    assert.equal(calls[1].url, "http://x/branding");
    assert.equal(calls[1].init.method, "PUT");
    calls.length = 0;
    await sync.pushBrandingWithLogo({ ...fallback, customLogoUrl: "file:///tmp/logo.png" }, { baseUrl: "http://x", accessToken: "1|tk" });
    assert.deepEqual(calls.map((c) => `${c.init.method} ${c.url}`), ["POST http://x/branding/logo", "PUT http://x/branding"]);
    assert.ok(calls[0].init.body instanceof FormData);
    assert.equal("logoUrl" in JSON.parse(calls[1].init.body), false);
  } finally {
    global.fetch = orig;
    console.warn = warn;
  }
});
