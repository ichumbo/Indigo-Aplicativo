const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const root = process.cwd();
const outDir = path.join(os.tmpdir(), "dragoncorp-activity-calendar-tests");
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
execFileSync(process.platform === "win32" ? "npx.cmd" : "npx", ["tsc", "--outDir", outDir, "--module", "commonjs", "--target", "ES2020", "--skipLibCheck", path.join(root, "services", "activity-calendar-service.ts")], { cwd: root, stdio: "inherit" });
const { buildMonthGrid, weeksInARow, trainedInMonth } = require(path.join(outDir, "activity-calendar-service.js"));

const today = new Date(2026, 11, 14); // segunda, 14/12/2026

test("grade de dezembro/2026 começa na segunda 30/11 e tem 5 semanas", () => {
  const weeks = buildMonthGrid(2026, 11, ["2026-12-01"], today);
  assert.equal(weeks.length, 5);
  assert.equal(weeks[0].days[0].key, "2026-11-30");
  assert.equal(weeks[0].days[0].inMonth, false);
  assert.equal(weeks[0].days[1].trained, true);
  assert.equal(weeks[2].isCurrent, true);
  assert.equal(weeks[2].days[0].isToday, true);
});

test("semanas seguidas ignoram a semana atual ainda sem treino", () => {
  assert.equal(weeksInARow(["2026-12-01", "2026-12-09"], today), 2);
  assert.equal(weeksInARow(["2026-12-01", "2026-12-09", "2026-12-14"], today), 3);
  assert.equal(weeksInARow(["2026-11-20"], today), 0);
});

test("histórico do mês sem repetidos, do mais recente", () => {
  assert.deepEqual(trainedInMonth(["2026-12-01", "2026-12-09", "2026-12-01", "2026-11-03"], 2026, 11), ["2026-12-09", "2026-12-01"]);
});
