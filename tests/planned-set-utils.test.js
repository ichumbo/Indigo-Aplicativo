const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const root = process.cwd();
const outDir = path.join(os.tmpdir(), "dragoncorp-planned-set-tests");
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
execFileSync(
  process.platform === "win32" ? "npx.cmd" : "npx",
  ["tsc", "--outDir", outDir, "--module", "commonjs", "--target", "ES2020", "--skipLibCheck", path.join(root, "services", "planned-set-utils.ts")],
  { cwd: root, stdio: "inherit" },
);
const u = require(path.join(outDir, "planned-set-utils.js"));

const webSets = [
  { setNumber: 1, reps: 10, load: 60, restSeconds: 90, rpe: 7 },
  { setNumber: 2, reps: "8", load: "80", restSeconds: "120", rpe: "8" },
  { setNumber: 3, reps: "6", load: "", restSeconds: 150 },
];

test("normaliza formato do portal (numeros/strings) com RPE por serie", () => {
  const sets = u.normalizePlannedSetDetails(webSets, "set-x");
  assert.equal(sets.length, 3);
  assert.deepEqual(sets[0], { id: "set-x-1", setNumber: 1, reps: "10", load: "60", restSeconds: 90, rpe: "7" });
  assert.equal(sets[1].restSeconds, 120);
  assert.equal(sets[2].rpe, undefined);
});

test("aceita JSON string e ignora lixo", () => {
  assert.equal(u.normalizePlannedSetDetails(JSON.stringify(webSets)).length, 3);
  assert.equal(u.normalizePlannedSetDetails(null), undefined);
  assert.equal(u.normalizePlannedSetDetails([]), undefined);
  assert.equal(u.normalizePlannedSetDetails("{quebrado"), undefined);
});

test("alvo por serie e texto '8 × 80 kg · RPE 8'", () => {
  const ex = { plannedSets: 3, plannedSetDetails: webSets, plannedReps: 12, plannedLoad: 50, restSeconds: 60 };
  const t2 = u.getPlannedSetTarget(ex, 2);
  assert.deepEqual(t2, { reps: "8", load: "80", restSeconds: 120, rpe: "8" });
  assert.equal(u.formatPlannedSetTarget(t2, "kg"), "8 × 80 kg · RPE 8");
  // serie sem carga cai no valor unico do exercicio
  assert.equal(u.getPlannedSetTarget(ex, 3).load, "50");
  assert.equal(u.getPlannedSetCount(ex), 3);
});

test("retrocompativel com treino antigo (valor unico)", () => {
  const old = { plannedSets: 4, plannedRepsMin: 8, plannedRepsMax: 12, plannedLoad: 30, restSeconds: 45 };
  const t = u.getPlannedSetTarget(old, 3);
  assert.deepEqual(t, { reps: "8-12", load: "30", restSeconds: 45, rpe: "" });
  assert.equal(u.formatPlannedSetTarget(t), "8-12 × 30 kg");
  assert.equal(u.getPlannedSetCount(old), 4);
  assert.equal(u.formatPlannedSetTarget({ reps: "10", load: "Livre", rpe: "" }), "10 × Livre");
});
