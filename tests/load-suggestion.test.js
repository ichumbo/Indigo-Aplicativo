const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const root = process.cwd();
const outDir = path.join(os.tmpdir(), "dragoncorp-load-suggestion-tests");
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
execFileSync(
  process.platform === "win32" ? "npx.cmd" : "npx",
  [
    "tsc", "--outDir", outDir, "--module", "commonjs", "--target", "ES2020", "--skipLibCheck",
    path.join(root, "services", "load-suggestion-service.ts"),
    path.join(root, "services", "rest-timer-service.ts"),
  ],
  { cwd: root, stdio: "inherit" },
);
const { getLastExerciseSets, suggestLoad, getLoadStep, formatLoadNumber } = require(path.join(outDir, "load-suggestion-service.js"));
const timer = require(path.join(outDir, "rest-timer-service.js"));

const set = (load, reps, extra = {}) => ({ exerciseId: "supino", executedLoad: load, executedReps: reps, completed: true, ...extra });
const exec = (startedAt, sets, status = "completed") => ({ status, startedAt, sets });
const range = { loadUnit: "kg", plannedRepsMin: 8, plannedRepsMax: 10 };

test("pega a execucao concluida mais recente com o exercicio", () => {
  const last = getLastExerciseSets(
    [
      exec("2026-12-01T10:00:00Z", [set(40, 10)]),
      exec("2026-12-10T10:00:00Z", [set(45, 10), set(45, 9)]),
      exec("2026-12-12T10:00:00Z", [set(50, 10)], "in_progress"),
      exec("2026-12-11T10:00:00Z", [{ ...set(30, 10), exerciseId: "remada" }]),
    ],
    "supino",
  );
  assert.equal(last.date, "2026-12-10T10:00:00Z");
  assert.deepEqual(last.sets, [{ load: 45, reps: 10 }, { load: 45, reps: 9 }]);
});

test("ignora aquecimento, series nao concluidas e sem carga", () => {
  const last = getLastExerciseSets(
    [exec("2026-12-10T10:00:00Z", [set(20, 15, { warmup: true }), set(45, 10, { completed: false }), set(undefined, 10), set(45, 8)])],
    "supino",
  );
  assert.deepEqual(last.sets, [{ load: 45, reps: 8 }]);
});

test("sem historico nao sugere nada", () => {
  assert.equal(suggestLoad(range, undefined), undefined);
  assert.equal(getLastExerciseSets([], "supino"), undefined);
});

test("bateu o topo em todas as series: 45 kg -> 47,5 kg", () => {
  const result = suggestLoad(range, { date: "x", sets: [{ load: 45, reps: 10 }, { load: 45, reps: 11 }, { load: 45, reps: 10 }] });
  assert.equal(result.action, "increase");
  assert.equal(result.suggestedLoad, 47.5);
  assert.equal(formatLoadNumber(result.suggestedLoad), "47,5");
});

test("5% arredondado ao passo do equipamento", () => {
  assert.equal(suggestLoad(range, { date: "x", sets: [{ load: 100, reps: 10 }] }).suggestedLoad, 105);
  assert.equal(suggestLoad(range, { date: "x", sets: [{ load: 12, reps: 10 }] }).suggestedLoad, 13);
  assert.equal(getLoadStep(12, "kg"), 1);
  assert.equal(getLoadStep(60, "kg"), 2.5);
  assert.equal(suggestLoad({ ...range, loadUnit: "lb" }, { date: "x", sets: [{ load: 100, reps: 10 }] }).suggestedLoad, 105);
});

test("nao bateu o topo em todas: mantem", () => {
  const result = suggestLoad(range, { date: "x", sets: [{ load: 45, reps: 10 }, { load: 45, reps: 8 }] });
  assert.equal(result.action, "keep");
  assert.equal(result.suggestedLoad, 45);
});

test("caiu muito abaixo do piso: reduz", () => {
  const result = suggestLoad(range, { date: "x", sets: [{ load: 45, reps: 9 }, { load: 45, reps: 5 }] });
  assert.equal(result.action, "decrease");
  assert.equal(result.suggestedLoad, 42.5);
});

test("rep fixa usa o mesmo valor como topo e piso", () => {
  assert.equal(suggestLoad({ loadUnit: "kg", plannedReps: 12 }, { date: "x", sets: [{ load: 30, reps: 12 }] }).action, "increase");
});

test("base fora da grade cai no multiplo do passo", () => {
  assert.equal(suggestLoad(range, { date: "x", sets: [{ load: 78, reps: 10 }] }).suggestedLoad, 80);
  assert.equal(suggestLoad(range, { date: "x", sets: [{ load: 78, reps: 4 }] }).suggestedLoad, 77.5);
  assert.equal(suggestLoad(range, { date: "x", sets: [{ load: 12.5, reps: 10 }] }).suggestedLoad, 13);
});

test("unidade sem carga nao sugere", () => {
  assert.equal(suggestLoad({ loadUnit: "bodyweight", plannedReps: 10 }, { date: "x", sets: [{ load: 1, reps: 10 }] }), undefined);
});

test("timer usa timestamps e respeita ajustes", () => {
  assert.equal(timer.resolveRestSeconds(undefined, 0, 120), 120);
  assert.equal(timer.resolveRestSeconds(undefined), 90);
  const t = timer.startRestTimer(90, 1000);
  assert.equal(timer.getRemainingMs(t, 31000), 60000);
  const plus = timer.adjustRestTimer(t, 15, 31000);
  assert.equal(timer.getRemainingMs(plus, 31000), 75000);
  const minus = timer.adjustRestTimer(t, -120, 31000);
  assert.equal(timer.isRestFinished(minus, 31000), true);
  assert.deepEqual(timer.formatRestClock(65000), { minutes: "1", seconds: "05" });
  assert.equal(timer.getRestProgress(t, 1000 + 45000), 0.5);
});
