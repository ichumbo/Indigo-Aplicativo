// "Minha atividade": o texto precisa sair igual ao formato que os personais usam no WhatsApp.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const ts = require("typescript");

const src = fs.readFileSync(path.join(__dirname, "..", "services", "aerobic-activity-format.ts"), "utf8");
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const mod = { exports: {} };
new Function("module", "exports", "require", js)(mod, mod.exports, require);
const f = mod.exports;

const text = (day) => day.lines.map((l) => l.map((s) => s.text).join(""));

test("segunda: dois blocos, descanso e volta calma", () => {
  const day = f.conconiDayToPrescription({
    id: "s", dayOfWeek: "Segunda", intervalsCount: 3, activeDurationMinutes: 2, activeSpeedKmh: 10.5,
    pauseDurationMinutes: 1, pauseSpeedKmh: 5, continuousMinutes: 9, continuousSpeedKmh: 9.5, totalVolumeMinutes: 23, description: "",
  });
  const out = f.formatAerobicDay(day);
  assert.deepEqual(text(out), [
    "Segunda - Bloco 1: 3x2 minutos ativos a 10.5 km/h e 1 minuto pausa ativa a 5 km/h",
    "<Descanse 2 minutos>",
    "Bloco 2: 9 minutos contínuos a 9.5 km/h",
    "Volta calma: 2 a 3 minutos a 3.5 - 4km/h",
  ]);
  assert.equal(f.durationLabel(out), "22 a 23 minutos");
  assert.equal(out.lines[0][0].kind, "day");
  assert.ok(out.lines[0].some((s) => s.kind === "block"));
});

test("quarta: só tiros, sem numerar bloco e sem volta calma", () => {
  const out = f.formatAerobicDay(f.conconiDayToPrescription({
    id: "q", dayOfWeek: "Quarta", intervalsCount: 7, activeDurationMinutes: 1, activeSpeedKmh: 11.5,
    pauseDurationMinutes: 2, pauseSpeedKmh: 5.5, totalVolumeMinutes: 21, description: "",
  }));
  assert.deepEqual(text(out), ["Quarta - 7x 1 minuto ativo a 11.5 km/h e 2 minutos pausa ativa a 5.5 km/h"]);
  assert.equal(f.durationLabel(out), "21 minutos");
});

test("sexta: tiros em segundos", () => {
  const out = f.formatAerobicDay(f.conconiDayToPrescription({
    id: "x", dayOfWeek: "Sexta", intervalsCount: 5, activeDurationMinutes: 0.5, activeSpeedKmh: 12,
    pauseDurationMinutes: 0.5, pauseSpeedKmh: 6, continuousMinutes: 10, continuousSpeedKmh: 9.5, totalVolumeMinutes: 20, description: "",
  }));
  assert.equal(text(out)[0], "Sexta - Bloco 1: 5x30 segundos ativos a 12 km/h e 30 segundos pausa ativa a 6 km/h");
  assert.equal(f.durationLabel(out), "19 a 20 minutos");
});

test("texto para WhatsApp separa a duração", () => {
  const day = f.formatAerobicDay(f.conconiDayToPrescription({ id: "c", dayOfWeek: "Terça", continuousMinutes: 20, continuousSpeedKmh: 8, totalVolumeMinutes: 20, description: "", cooldownText: "" }));
  assert.equal(f.activityToPlainText([day]), "Terça - 20 minutos contínuos a 8 km/h\n\nDuração: 20 minutos");
});
