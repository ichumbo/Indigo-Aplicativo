const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const ts = require("typescript");

const storage = new Map();
const mockAsyncStorage = {
  getItem: async (key) => storage.get(key) ?? null,
  setItem: async (key, val) => storage.set(key, String(val)),
  removeItem: async (key) => storage.delete(key),
};

function load(relPath) {
  const src = fs.readFileSync(path.join(__dirname, "..", relPath), "utf8");
  const js = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText;
  const mod = { exports: {} };
  const localRequire = (request) => {
    if (request === "@react-native-async-storage/async-storage") return { __esModule: true, default: mockAsyncStorage };
    if (request.startsWith("./")) throw new Error(`Dependência real não deveria carregar no teste: ${request}`);
    return require(request);
  };
  new Function("module", "exports", "require", js)(mod, mod.exports, localRequire);
  return mod.exports;
}

const today = load("services/trainer-today-service.ts");
const weeks = load("services/week-template-store.ts");

const NOW = new Date(2026, 11, 13, 15, 0, 0);
const daysAgo = (n, hour = 9) => new Date(2026, 11, 13 - n, hour, 30).toISOString();

test("painel do dia classifica treinou hoje, sumido, vencendo e dor", () => {
  const students = [
    { id: "a", name: "Ana Souza", status: "ativo", lastActivityAt: daysAgo(0, 7), workoutExpirationAt: daysAgo(-30), phone: "11999990000" },
    { id: "b", name: "Bruno Lima", status: "ativo", lastActivityAt: daysAgo(6), workoutExpirationAt: daysAgo(-3) },
    { id: "c", name: "Carla", status: "ativo", lastActivityAt: daysAgo(2), workoutExpirationAt: daysAgo(2) },
    { id: "d", name: "Davi", status: "pausado", lastActivityAt: daysAgo(20), workoutExpirationAt: daysAgo(5) },
    { id: "e", name: "Eva", status: "ativo", lastActivityAt: daysAgo(4), workoutExpirationAt: daysAgo(-8) },
    { id: "f", name: "Fabio", status: "ativo", lastActivityAt: daysAgo(10), workoutExpirationAt: daysAgo(-7), hasNoWorkout: true },
  ];
  const feedbacks = [
    { studentId: "e", hasPain: true, painRegion: "joelho", finishedAt: daysAgo(1) },
    { studentId: "c", hasPain: true, finishedAt: daysAgo(12) },
    { studentId: "b", hasPain: false, finishedAt: daysAgo(6) },
  ];
  const panel = today.buildTrainerTodayPanel(students, feedbacks, NOW);
  const ids = (k) => panel.sections[k].map((i) => i.studentId);

  assert.deepEqual(ids("trained"), ["a"]);
  assert.deepEqual(ids("missing"), ["f", "b"], "ordenado por mais dias sumido; pausado fica fora");
  assert.deepEqual(ids("expiring"), ["c", "b"], "vencido primeiro; 8 dias e sem treino ficam fora");
  assert.deepEqual(ids("pain"), ["e"], "dor antiga (12 dias) não entra");
  assert.deepEqual(panel.counts, { trained: 1, missing: 2, expiring: 2, pain: 1 });

  const bruno = panel.sections.missing.find((i) => i.studentId === "b");
  assert.equal(bruno.days, 6);
  assert.match(bruno.whatsappMessage, /^Oi, Bruno, senti sua falta nos treinos/);
  assert.match(panel.sections.expiring[0].detail, /Vencido há 2 dias/);
  assert.match(panel.sections.pain[0].detail, /joelho/);
  assert.equal(panel.sections.trained[0].phone, "11999990000");
});

test("feedback de hoje conta como treinou hoje mesmo com última atividade antiga", () => {
  const panel = today.buildTrainerTodayPanel(
    [{ id: "x", name: "Xavier", status: "ativo", lastActivityAt: daysAgo(9) }],
    [{ studentId: "x", hasPain: false, finishedAt: daysAgo(0, 8) }],
    NOW,
  );
  assert.equal(panel.counts.trained, 1);
  assert.equal(panel.counts.missing, 0);
});

test("painel vazio não quebra", () => {
  const panel = today.buildTrainerTodayPanel([], [], NOW);
  assert.equal(panel.totalStudents, 0);
  assert.deepEqual(panel.counts, { trained: 0, missing: 0, expiring: 0, pain: 0 });
});

function sampleTemplate() {
  return weeks.buildWeekTemplate({
    trainerId: "t1",
    name: "Hipertrofia 3x",
    validityDays: 28,
    sessions: [
      {
        name: "Treino A", objective: "Peito", muscleGroups: ["Peito"], level: "intermediario",
        estimatedDurationMinutes: 50, recommendedDays: ["seg"], order: 0,
        sections: [{ id: "s1", title: "Principal", order: 0 }],
        exercises: [
          { id: "e1", name: "Supino", type: "musculacao", muscleGroup: "Peito", order: 0, sectionId: "s1", combinationId: "c1", plannedSets: 4, loadUnit: "kg", unilateral: false, warmupSet: false, validSet: true },
          { id: "e2", name: "Crucifixo", type: "musculacao", muscleGroup: "Peito", order: 1, sectionId: "s1", combinationId: "c1", plannedSets: 3, loadUnit: "kg", unilateral: false, warmupSet: false, validSet: true },
        ],
      },
    ],
    aerobic: [{ title: "Caminhada", objective: "Base", prescriptionMode: "time", mesocycleWeeks: 4, daysPrescription: [{ id: "d1", dayOfWeek: "ter", sessionTitle: "Leve", prescriptionMode: "time", warmupMinutes: 5, blocks: [], cooldownMinutes: 5, totalDurationMinutes: 30 }] }],
  });
}

function fakeDeps(existing = {}) {
  const created = [];
  const aerobic = [];
  const plans = [];
  return {
    created, aerobic, plans,
    deps: {
      ensurePlan: async (studentId) => { plans.push(studentId); return { id: `plan-${studentId}` }; },
      countExistingSessions: async (studentId) => existing[studentId] ?? 0,
      createSession: async (input) => { created.push(input); return input; },
      saveAerobic: async (record) => { aerobic.push(record); return record; },
    },
  };
}

test("aplicar modelo a vários alunos gera cópias independentes e só toca a seleção", async () => {
  const template = sampleTemplate();
  const snapshot = JSON.stringify(template);
  const { created, aerobic, plans, deps } = fakeDeps();
  const result = await weeks.applyWeekTemplateToStudents(
    template,
    [{ id: "s1", name: "Ana" }, { id: "s2", name: "Bia" }, { id: "s1", name: "Ana" }],
    { now: NOW },
    deps,
  );

  assert.deepEqual(result.applied, ["s1", "s2"]);
  assert.equal(result.sessionsCreated, 2);
  assert.equal(result.aerobicCreated, 2);
  assert.deepEqual(plans, ["s1", "s2"]);
  assert.deepEqual(created.map((c) => c.planId), ["plan-s1", "plan-s2"]);
  assert.deepEqual(aerobic.map((a) => a.studentId), ["s1", "s2"]);
  assert.ok(!plans.includes("s3"), "aluno fora da seleção não é tocado");

  const [a, b] = created;
  assert.notEqual(a.exercises[0].id, b.exercises[0].id);
  assert.notEqual(a.exercises[0].id, "e1");
  assert.notEqual(a.sections[0].id, b.sections[0].id);
  assert.equal(a.exercises[0].sectionId, a.sections[0].id, "seção remapeada");
  assert.equal(a.exercises[0].combinationId, a.exercises[1].combinationId, "combinação preservada");
  assert.notEqual(a.exercises[0].combinationId, b.exercises[0].combinationId);
  assert.notEqual(aerobic[0].id, aerobic[1].id);
  assert.notEqual(aerobic[0].daysPrescription[0].id, aerobic[1].daysPrescription[0].id);

  a.exercises[0].plannedSets = 99;
  aerobic[0].daysPrescription[0].totalDurationMinutes = 999;
  assert.equal(b.exercises[0].plannedSets, 4);
  assert.equal(aerobic[1].daysPrescription[0].totalDurationMinutes, 30);
  assert.equal(JSON.stringify(template), snapshot, "modelo original intacto");
  assert.equal(new Date(a.validUntil).getTime() - NOW.getTime(), 28 * 86400000);
});

test("aluno com treino existente só recebe modelo após confirmação", async () => {
  const template = sampleTemplate();
  const first = fakeDeps({ s2: 3 });
  const pending = await weeks.applyWeekTemplateToStudents(template, [{ id: "s1", name: "A" }, { id: "s2", name: "B" }], { now: NOW }, first.deps);
  assert.deepEqual(pending.applied, ["s1"]);
  assert.deepEqual(pending.needsConfirmation, ["s2"]);
  assert.ok(first.created.every((c) => c.planId !== "plan-s2"));
  assert.ok(first.aerobic.every((r) => r.studentId !== "s2"));

  const second = fakeDeps({ s2: 3 });
  const confirmed = await weeks.applyWeekTemplateToStudents(template, [{ id: "s2", name: "B" }], { confirmedStudentIds: ["s2"], now: NOW }, second.deps);
  assert.deepEqual(confirmed.applied, ["s2"]);
  assert.equal(second.created.length, 1);
});

test("falha de publicação cai para rascunho", async () => {
  const { deps } = fakeDeps();
  const modes = [];
  deps.createSession = async (input) => { modes.push(input.publishMode); if (input.publishMode === "now") throw new Error("inválido"); };
  const result = await weeks.applyWeekTemplateToStudents(sampleTemplate(), [{ id: "s1", name: "A" }], { now: NOW }, deps);
  assert.deepEqual(modes, ["now", "draft"]);
  assert.equal(result.sessionsCreated, 1);
});

test("modelos persistem por personal", async () => {
  storage.clear();
  const saved = await weeks.saveWeekTemplate(sampleTemplate());
  assert.equal((await weeks.listWeekTemplates("t1")).length, 1);
  assert.equal((await weeks.listWeekTemplates("outro")).length, 0);
  await weeks.deleteWeekTemplate("t1", saved.id);
  assert.equal((await weeks.listWeekTemplates("t1")).length, 0);
});
