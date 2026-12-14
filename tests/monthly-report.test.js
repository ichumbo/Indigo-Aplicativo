const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const root = process.cwd();
const outDir = path.join(os.tmpdir(), "dragoncorp-monthly-report-tests");
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
execFileSync(process.platform === "win32" ? "npx.cmd" : "npx", ["tsc", "--outDir", outDir, "--module", "commonjs", "--target", "ES2020", "--skipLibCheck", path.join(root, "services", "monthly-report-html.ts")], { cwd: root, stdio: "inherit" });
const R = require(path.join(outDir, "monthly-report-html.js"));

const today = new Date(2026, 11, 14);
const input = {
  year: 2026,
  month: 11,
  studentName: "Ana <script>alert(1)</script>",
  trainedKeys: ["2026-12-01", "2026-12-03", "2026-12-08", "2026-12-08", "2026-11-30"],
  goalDays: 12,
  weights: [{ date: "2026-12-01", weightKg: 74.8 }, { date: "2026-12-12", weightKg: 73.9 }, { date: "2026-11-20", weightKg: 76 }],
  sets: [
    { exerciseName: "Agachamento", load: 80, unit: "kg", date: "2026-11-10" },
    { exerciseName: "Agachamento", load: 90, unit: "kg", date: "2026-12-08" },
    { exerciseName: "Supino", load: 50, unit: "kg", date: "2026-11-10" },
    { exerciseName: "Supino", load: 45, unit: "kg", date: "2026-12-03" },
  ],
  hydration: [
    { date: "2026-12-01", targetMl: 2500, consumedMl: 2000 },
    { date: "2026-12-02", targetMl: 2500, consumedMl: 3000 },
    { date: "2026-11-02", targetMl: 2500, consumedMl: 100 },
  ],
  checkins: [
    { id: "a", studentId: "s", weekKey: "2026-W50", createdAt: "", updatedAt: "", sleep: 2, energy: 3, stress: 4, pain: { has: true, location: "Joelho", intensity: 5 }, diet: 4, training: 5, comment: "<img src=x onerror=alert(1)>" },
  ],
  trainerNote: "Mandou bem & segue <b>firme</b>",
};

test("dados do mês: frequência, peso, recordes, hidratação, check-ins", () => {
  const d = R.buildMonthlyReportData(input);
  assert.deepEqual(d.trainedDays, ["2026-12-01", "2026-12-03", "2026-12-08"]);
  assert.equal(d.goalDays, 12);
  assert.equal(d.weights.length, 2);
  assert.equal(d.weightDelta, -0.9);
  const agach = d.exercises.find((e) => e.exerciseName === "Agachamento");
  const supino = d.exercises.find((e) => e.exerciseName === "Supino");
  assert.equal(agach.isRecord, true);
  assert.equal(agach.previousBest, 80);
  assert.equal(supino.isRecord, false);
  assert.equal(d.hydrationAvgMl, 2500);
  assert.equal(d.hydrationDays, 2);
  assert.equal(d.checkins.length, 1);
  assert.equal(R.buildMonthlyReportData({ ...input, goalDays: undefined }).goalDays, 13);
});

test("HTML contém os dados e a identidade do personal", () => {
  const html = R.buildMonthlyReportHtml(R.buildMonthlyReportData(input), { primaryColor: "#2266FF", businessName: "Team Força", displayName: "Carlos", professionalId: "CREF 1" }, today);
  for (const re of [/Relatório mensal · Dezembro 2026/, /3 \/ 12/, /74,8 kg/, /-0,9 kg/, /Agachamento/, /Recorde/, /2,5 L/, /7–13 dez/, /Joelho 5\/10/, /#2266FF/, /Team Força/, /<svg/, /Observação do personal/]) {
    assert.match(html, re, String(re));
  }
});

test("escapa texto do usuário e bloqueia cor/logo maliciosos", () => {
  const html = R.buildMonthlyReportHtml(
    R.buildMonthlyReportData(input),
    { primaryColor: "red;}</style><script>x()</script>", businessName: "<b>X</b>", logoUrl: "javascript:alert(1)" },
    today
  );
  assert.ok(!html.includes("<script>"));
  assert.ok(!html.includes("<img src=x"));
  assert.ok(!html.includes("<b>firme</b>"));
  assert.ok(!html.includes("javascript:"));
  assert.ok(!html.includes("<b>X</b>"));
  assert.match(html, /Ana &lt;script&gt;/);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.match(html, /Mandou bem &amp; segue/);
  assert.match(html, /#D90000/);
  const withLogo = R.buildMonthlyReportHtml(R.buildMonthlyReportData(input), { logoUrl: 'https://x.com/a.png" onerror="y' }, today);
  assert.ok(!withLogo.includes('" onerror'));
  assert.ok(!withLogo.includes("<img class"));
  assert.equal(R.escapeHtml(`"'&<>`), "&quot;&#39;&amp;&lt;&gt;");
});
