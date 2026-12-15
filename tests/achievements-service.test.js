const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const root = process.cwd();
const outDir = path.join(os.tmpdir(), "dragoncorp-achievements-tests");
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
execFileSync(process.platform === "win32" ? "npx.cmd" : "npx", ["tsc", "--outDir", outDir, "--module", "commonjs", "--target", "ES2020", "--skipLibCheck", path.join(root, "services", "achievements-logic.ts")], { cwd: root, stdio: "inherit" });
const { buildAchievements, computePersonalRecords, weekStreakMilestoneDates, hydrationStreak, isRecentRecord, unseenAchievements } = require(path.join(outDir, "achievements-logic.js"));

const today = new Date(2026, 11, 14); // segunda 14/12/2026
const pad = (n) => String(n).padStart(2, "0");

// um treino por semana (segundas), N semanas terminando na semana passada
function weeklyKeys(n) {
  const keys = [];
  for (let i = n; i >= 1; i -= 1) {
    const d = new Date(2026, 11, 14 - 7 * i);
    keys.push(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`);
  }
  return keys;
}

test("semanas seguidas: marcos 4 e 8 com data de desbloqueio, 12 em progresso", () => {
  const keys = weeklyKeys(9);
  const s = buildAchievements({ trainedKeys: keys, sets: [], hydration: [] }, today);
  const byId = Object.fromEntries(s.achievements.map((a) => [a.id, a]));
  assert.equal(s.currentWeeks, 9);
  assert.equal(byId["weeks-4"].unlocked, true);
  assert.equal(byId["weeks-4"].unlockedAt, keys[3]);
  assert.equal(byId["weeks-8"].unlockedAt, keys[7]);
  assert.equal(byId["weeks-12"].unlocked, false);
  assert.equal(byId["weeks-12"].progress, 9);
});

test("sequência quebrada guarda a melhor sequência", () => {
  const { best } = weekStreakMilestoneDates(["2026-01-05", "2026-01-12", "2026-01-19", "2026-03-02"]);
  assert.equal(best, 3);
});

test("totais de treino contam dias distintos", () => {
  const keys = Array.from({ length: 12 }, (_, i) => `2026-10-${pad(i + 1)}`);
  const s = buildAchievements({ trainedKeys: [...keys, keys[0]], sets: [], hydration: [] }, today);
  const byId = Object.fromEntries(s.achievements.map((a) => [a.id, a]));
  assert.equal(s.totalWorkouts, 12);
  assert.equal(byId["first-workout"].unlockedAt, "2026-10-01");
  assert.equal(byId["workouts-10"].unlocked, true);
  assert.equal(byId["workouts-10"].unlockedAt, "2026-10-10");
  assert.equal(byId["workouts-25"].progress, 12);
});

test("recordes: maior carga por exercício, ignora aquecimento e unidade sem peso", () => {
  const records = computePersonalRecords([
    { exerciseName: "Supino reto", load: 60, unit: "kg", date: "2026-11-01" },
    { exerciseName: "supino reto", load: 70, unit: "kg", date: "2026-12-10" },
    { exerciseName: "Supino reto", load: 90, unit: "kg", date: "2026-12-11", warmup: true },
    { exerciseName: "Agachamento", load: 100, unit: "kg", date: "2026-10-01" },
    { exerciseName: "Esteira", load: 8, unit: "level", date: "2026-12-12" },
  ]);
  assert.equal(records.length, 2);
  assert.deepEqual(records[0], { exerciseName: "Agachamento", load: 100, unit: "kg", date: "2026-10-01" });
  assert.equal(records[1].load, 70);
  assert.equal(records[1].date, "2026-12-10");
  assert.equal(isRecentRecord(records[1], today), true);
  assert.equal(isRecentRecord(records[0], today), false);
  const s = buildAchievements({ trainedKeys: [], sets: [{ exerciseName: "Remada", load: 40, unit: "kg", date: "2026-12-01" }], hydration: [] }, today);
  assert.equal(s.achievements.find((a) => a.id === "records-1").unlockedAt, "2026-12-01");
});

test("hidratação: 7 dias seguidos com meta batida", () => {
  const days = Array.from({ length: 7 }, (_, i) => ({ date: `2026-12-0${i + 1}`, targetMl: 2000, consumedMl: 2100 }));
  assert.deepEqual(hydrationStreak(days), { best: 7, reachedAt: "2026-12-07" });
  days[3].consumedMl = 1000;
  assert.equal(hydrationStreak(days).best, 3);
});

test("não vistas: só desbloqueadas fora da lista", () => {
  const s = buildAchievements({ trainedKeys: ["2026-12-01"], sets: [], hydration: [] }, today);
  assert.deepEqual(unseenAchievements(s.achievements, []).map((a) => a.id), ["first-workout"]);
  assert.equal(unseenAchievements(s.achievements, ["first-workout"]).length, 0);
});
