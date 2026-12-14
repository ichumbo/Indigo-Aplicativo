const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const root = process.cwd();
const outDir = path.join(os.tmpdir(), "dragoncorp-weekly-summary-tests");
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
execFileSync(process.platform === "win32" ? "npx.cmd" : "npx", ["tsc", "--outDir", outDir, "--module", "commonjs", "--target", "ES2020", "--skipLibCheck", path.join(root, "services", "weekly-summary-service.ts")], { cwd: root, stdio: "inherit" });
const S = require(path.join(outDir, "weekly-summary-service.js"));

test("domingo mostra sempre e resume a semana corrente", () => {
  const sunday = new Date(2026, 11, 13, 19, 0);
  assert.equal(S.shouldShowWeeklySummary(sunday, []), true);
  const r = S.summaryWeekRange(sunday);
  assert.equal(S.toDayKey(r.start), "2026-12-07");
  assert.equal(S.toDayKey(r.end), "2026-12-13");
});

test("segunda até 12h mostra; depois só com treino na semana anterior", () => {
  assert.equal(S.shouldShowWeeklySummary(new Date(2026, 11, 14, 9), []), true);
  assert.equal(S.shouldShowWeeklySummary(new Date(2026, 11, 14, 15), []), false);
  assert.equal(S.shouldShowWeeklySummary(new Date(2026, 11, 16, 15), ["2026-12-09"]), true);
  assert.equal(S.shouldShowWeeklySummary(new Date(2026, 11, 16, 15), ["2026-12-15"]), false);
});

test("agrega treinos, água média e variação de peso da semana anterior", () => {
  const s = S.buildWeeklySummary({
    now: new Date(2026, 11, 16, 10),
    trainedKeys: ["2026-12-07", "2026-12-09T10:00:00Z", "2026-12-09", "2026-12-15"],
    trainingsGoal: 3,
    hydrationByDay: { "2026-12-07": { consumedMl: 2000 }, "2026-12-08": { consumedMl: 1000 }, "2026-12-15": { consumedMl: 3000 } },
    waterGoalMl: 2500,
    weights: [
      { date: "2026-12-07", weight: 80.4 },
      { date: "12/12", weight: 79.8 },
      { date: "2026-12-01", weight: 82 },
    ],
    trainerNote: "  Foco no sono  ",
  });
  assert.equal(s.label, "07/12 a 13/12");
  assert.equal(s.trainingsDone, 2);
  assert.equal(s.waterAvgMl, 1500);
  assert.equal(s.waterDaysLogged, 2);
  assert.equal(s.weightDelta, -0.6);
  assert.equal(s.trainerNote, "Foco no sono");
  assert.equal(s.hasData, true);
});

test("semana vazia: sem dados e sem recado", () => {
  const s = S.buildWeeklySummary({ now: new Date(2026, 11, 13), trainedKeys: [], trainingsGoal: 4, hydrationByDay: {}, waterGoalMl: 2000, weights: [], trainerNote: "" });
  assert.equal(s.hasData, false);
  assert.equal(s.waterAvgMl, null);
  assert.equal(s.weightDelta, null);
  assert.equal(s.trainerNote, null);
});
