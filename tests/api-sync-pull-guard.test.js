const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const mod = path.join(process.cwd(), "services", "api-sync-service.ts");

test("pull de sincronização exige studentId ou trainerId e não chama a rede sem filtro", async () => {
  const { pullLatestDataFromBackend } = await import(mod);
  let calls = 0;
  const original = global.fetch;
  global.fetch = async () => { calls++; return { ok: true, json: async () => ({ workouts: [] }) }; };
  try {
    const semFiltro = await pullLatestDataFromBackend({ baseUrl: "http://x" });
    assert.equal(semFiltro.success, false);
    assert.equal(calls, 0);
    const comFiltro = await pullLatestDataFromBackend({ baseUrl: "http://x", studentId: "s1" });
    assert.equal(comFiltro.success, true);
    assert.equal(calls, 1);
  } finally {
    global.fetch = original;
  }
});

test("sync envia Authorization Bearer quando há token do backend", async () => {
  const { pullLatestDataFromBackend, pushMobileExecutionsToBackend } = await import(mod);
  const seen = [];
  const original = global.fetch;
  global.fetch = async (_url, init) => { seen.push(init?.headers || {}); return { ok: true, json: async () => ({}) }; };
  try {
    await pullLatestDataFromBackend({ baseUrl: "http://x", studentId: "s1", authToken: "1|abc" });
    await pushMobileExecutionsToBackend([], { baseUrl: "http://x", authToken: "1|abc" });
    assert.equal(seen.length, 2);
    for (const h of seen) assert.equal(h.Authorization, "Bearer 1|abc");
  } finally {
    global.fetch = original;
  }
});
