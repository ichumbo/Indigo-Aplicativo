const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

// A lógica pura dos lembretes fica em services/weekly-summary-service.ts
// (reminders-service.ts depende de expo-notifications e não roda em node).
const root = process.cwd();
const outDir = path.join(os.tmpdir(), "dragoncorp-reminders-tests");
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
execFileSync(process.platform === "win32" ? "npx.cmd" : "npx", ["tsc", "--outDir", outDir, "--module", "commonjs", "--target", "ES2020", "--skipLibCheck", path.join(root, "services", "weekly-summary-service.ts")], { cwd: root, stdio: "inherit" });
const S = require(path.join(outDir, "weekly-summary-service.js"));

test("água 8h–20h a cada 2h gera 7 horários", () => {
  const t = S.computeWaterTimes({ hour: 8, minute: 0 }, { hour: 20, minute: 0 }, 2).map(S.formatClock);
  assert.deepEqual(t, ["08:00", "10:00", "12:00", "14:00", "16:00", "18:00", "20:00"]);
});

test("água com fim antes do início não agenda; intervalo de 3h", () => {
  assert.deepEqual(S.computeWaterTimes({ hour: 20, minute: 0 }, { hour: 8, minute: 0 }, 2), []);
  assert.equal(S.computeWaterTimes({ hour: 7, minute: 30 }, { hour: 21, minute: 0 }, 3).length, 5);
});

test("avaliação: aviso 1 dia antes no horário; passado ou inválido vira null", () => {
  const now = new Date(2026, 11, 14, 10);
  const d = S.assessmentReminderDate("2026-12-20", { hour: 9, minute: 0 }, now);
  assert.equal(d.getDate(), 19);
  assert.equal(d.getHours(), 9);
  assert.equal(S.assessmentReminderDate("2026-12-14", { hour: 9, minute: 0 }, now), null);
  assert.equal(S.assessmentReminderDate(undefined, { hour: 9, minute: 0 }, now), null);
  assert.equal(S.assessmentReminderDate("lixo", { hour: 9, minute: 0 }, now), null);
});

test("dias do plano viram weekday do expo; vazio = todos os dias", () => {
  assert.deepEqual(S.planWeekdays(["Segunda", "Terca", "Quinta"]), [2, 3, 5]);
  assert.deepEqual(S.planWeekdays(["Sábado", "domingo", "Quarta-feira"]), [1, 4, 7]);
  assert.deepEqual(S.planWeekdays([]), []);
});

test("ajuste de 15 min dá a volta no dia", () => {
  assert.deepEqual(S.shiftTime({ hour: 23, minute: 50 }, 15), { hour: 0, minute: 5 });
  assert.deepEqual(S.shiftTime({ hour: 0, minute: 0 }, -15), { hour: 23, minute: 45 });
});
