const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const root = process.cwd();
const outDir = path.join(os.tmpdir(), "dragoncorp-checkin-logic-tests");
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
execFileSync(process.platform === "win32" ? "npx.cmd" : "npx", ["tsc", "--outDir", outDir, "--module", "commonjs", "--target", "ES2020", "--skipLibCheck", path.join(root, "services", "checkin-logic.ts")], { cwd: root, stdio: "inherit" });
const L = require(path.join(outDir, "checkin-logic.js"));

const base = { sleep: 4, energy: 4, stress: 2, pain: { has: false }, diet: 4, training: 5 };
const mk = (weekKey, over = {}) => ({ id: weekKey, studentId: "s1", weekKey, createdAt: "", updatedAt: "", ...base, ...over });

test("semana ISO e semana de referência (domingo e segunda fecham a mesma semana)", () => {
  assert.equal(L.isoWeekKey(new Date(2026, 11, 14)), "2026-W51");
  assert.equal(L.isoWeekKey(new Date(2027, 0, 1)), "2026-W53");
  assert.equal(L.checkinWeekKey(new Date(2026, 11, 13)), "2026-W50"); // domingo
  assert.equal(L.checkinWeekKey(new Date(2026, 11, 14)), "2026-W50"); // segunda
  assert.equal(L.checkinWeekKey(new Date(2026, 11, 16)), "2026-W51"); // quarta
  assert.equal(L.previousWeekKey("2027-W01"), "2026-W53");
  assert.equal(L.weekRangeLabel("2026-W50"), "7–13 dez");
});

test("lembrete só domingo/segunda e só se a semana não foi respondida", () => {
  assert.equal(L.shouldPromptCheckin(new Date(2026, 11, 14), []), true);
  assert.equal(L.shouldPromptCheckin(new Date(2026, 11, 14), ["2026-W50"]), false);
  assert.equal(L.shouldPromptCheckin(new Date(2026, 11, 13), ["2026-W50"]), false);
  assert.equal(L.shouldPromptCheckin(new Date(2026, 11, 16), []), false);
});

test("upsert: 1 por semana, editar mantém createdAt, normaliza entradas", () => {
  let list = L.upsertWeeklyCheckin([], "s1", { ...base, sleep: 9, weightKg: "74,5" }, new Date(2026, 11, 13, 8));
  assert.equal(list.length, 1);
  assert.equal(list[0].sleep, 5);
  assert.equal(list[0].weightKg, 74.5);
  const created = list[0].createdAt;
  list = L.upsertWeeklyCheckin(list, "s1", { ...base, sleep: 2 }, new Date(2026, 11, 14, 20));
  assert.equal(list.length, 1);
  assert.equal(list[0].sleep, 2);
  assert.equal(list[0].createdAt, created);
  list = L.upsertWeeklyCheckin(list, "s1", base, new Date(2026, 11, 20));
  assert.deepEqual(list.map((c) => c.weekKey), ["2026-W50", "2026-W51"]);
  const n = L.normalizeCheckinInput({ pain: { has: true, location: "  Joelho ", intensity: 14 }, weightKg: "abc" });
  assert.deepEqual(n.pain, { has: true, location: "Joelho", intensity: 10 });
  assert.equal(n.weightKg, undefined);
});

test("alertas de piora: sono/energia caem >=2, estresse sobe >=2, dor nova/maior, aderência < 3", () => {
  const prev = mk("2026-W49");
  const bad = mk("2026-W50", { sleep: 2, energy: 2, stress: 4, pain: { has: true, location: "Lombar", intensity: 6 }, diet: 2, training: 2 });
  const r = L.compareCheckins(bad, prev);
  assert.deepEqual(r.alerts.map((a) => a.metric).sort(), ["diet", "energy", "pain", "sleep", "stress", "training"]);
  assert.equal(r.trends.sleep, "down");
  assert.equal(r.trends.stress, "up");
  assert.equal(r.trends.pain, "up");
  const mild = L.compareCheckins(mk("2026-W50", { sleep: 3, stress: 3 }), prev);
  assert.equal(mild.alerts.length, 0);
  const p1 = mk("2026-W49", { pain: { has: true, intensity: 4 } });
  assert.equal(L.compareCheckins(mk("2026-W50", { pain: { has: true, intensity: 4 } }), p1).alerts.length, 0);
  assert.equal(L.compareCheckins(mk("2026-W50", { pain: { has: true, intensity: 7 } }), p1).alerts[0].metric, "pain");
});

test("resumo usa só a semana imediatamente anterior; filtro por mês", () => {
  const s = L.summarizeStudentCheckins([mk("2026-W48", { sleep: 5 }), mk("2026-W50", { sleep: 2 })]);
  assert.equal(s.previous, undefined);
  assert.equal(s.trends.sleep, "none");
  assert.equal(L.summarizeStudentCheckins([]), null);
  assert.deepEqual(L.checkinsInMonth([mk("2026-W48"), mk("2026-W49"), mk("2026-W50")], 2026, 11).map((c) => c.weekKey), ["2026-W49", "2026-W50"]);
});
