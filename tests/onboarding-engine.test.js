const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const root = process.cwd();
const outDir = path.join(os.tmpdir(), "dragoncorp-onboarding-engine-tests");
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
const tsconfigPath = path.join(outDir, "tsconfig.json");
fs.writeFileSync(
  tsconfigPath,
  JSON.stringify({
    compilerOptions: { target: "ES2020", module: "commonjs", moduleResolution: "node", strict: true, skipLibCheck: true, outDir, rootDir: root },
    files: [path.join(root, "onboarding-engine", "index.ts"), path.join(root, "constants", "onboarding-tours.ts")],
  })
);
execFileSync(process.platform === "win32" ? "npx.cmd" : "npx", ["tsc", "-p", tsconfigPath], { cwd: root, stdio: "inherit" });

const engine = require(path.join(outDir, "onboarding-engine", "index.js"));
const { MOBILE_TOURS } = require(path.join(outDir, "constants", "onboarding-tours.js"));

const step = (id, extra = {}) => ({ id, title: id, body: id, ...extra });
const REGISTRY = [
  { id: "intro", module: "inicio", title: "Intro", description: "", screen: "*", roles: [], platforms: ["mobile", "web"], version: 1, autoStart: true, isIntro: true, order: 0,
    steps: [step("a"), step("b", { advanceOn: "action", actionEvent: "nav:students" }), step("c")] },
  { id: "alunos", module: "alunos", title: "Alunos", description: "", screen: "students", roles: ["TRAINER"], platforms: ["mobile"], version: 1, autoStart: true, steps: [step("x"), step("y")] },
  { id: "evolucao", module: "evolucao", title: "Evolução", description: "", screen: "evolution", roles: ["STUDENT"], platforms: ["mobile"], version: 1, autoStart: true, steps: [step("e")] },
  { id: "admin", module: "admin", title: "Admin", description: "", screen: "admin", roles: ["SUPER_ADMIN"], permissions: ["admin.panel"], platforms: ["mobile"], version: 1, steps: [step("z")] },
  { id: "web-only", module: "agenda", title: "Agenda", description: "", screen: "/agenda", roles: ["TRAINER"], platforms: ["web"], version: 1, steps: [step("w")] },
];

function memoryStorage() {
  const map = new Map();
  return { map, getItem: async (k) => (map.has(k) ? map.get(k) : null), setItem: async (k, v) => void map.set(k, v) };
}

function makeController(opts = {}) {
  let clock = 1000;
  const events = [];
  const storage = opts.storage ?? memoryStorage();
  const c = new engine.OnboardingController({
    registry: opts.registry ?? REGISTRY,
    platform: opts.platform ?? "mobile",
    storage,
    remote: opts.remote ?? null,
    namespace: "@test/onboarding",
    appVersion: "1.0.0",
    onEvent: (e) => events.push(e),
    now: () => (clock += 10),
    remoteDebounceMs: 0,
  });
  return { c, storage, events };
}

const tick = () => new Promise((r) => setTimeout(r, 5));

test("filtro por perfil, permissão e plataforma", () => {
  const ids = (user, platform) => engine.filterToursForUser(REGISTRY, user, platform).map((t) => t.id);
  assert.deepEqual(ids({ id: "1", role: "TRAINER" }, "mobile"), ["intro", "alunos"]);
  assert.deepEqual(ids({ id: "1", role: "STUDENT" }, "mobile"), ["intro", "evolucao"]);
  assert.deepEqual(ids({ id: "1", role: "SUPER_ADMIN" }, "mobile"), ["intro"]);
  assert.deepEqual(ids({ id: "1", role: "SUPER_ADMIN", permissions: ["admin.panel"] }, "mobile"), ["intro", "admin"]);
  assert.deepEqual(ids({ id: "1", role: "TRAINER" }, "web"), ["intro", "web-only"]);
});

test("aluno não consegue iniciar tour de personal", async () => {
  const { c } = makeController();
  await c.load({ id: "s1", role: "STUDENT" });
  assert.equal(c.start("alunos"), false);
  assert.equal(c.getSnapshot().active, null);
});

test("intro abre sozinho, avança por ação real e conclui", async () => {
  const { c, events } = makeController();
  await c.load({ id: "t1", role: "TRAINER" });
  c.setScreen("index");
  assert.equal(c.getSnapshot().activeTour.id, "intro");
  c.next();
  assert.equal(c.getSnapshot().activeStep.id, "b");
  assert.equal(c.notify("nav:outro"), false);
  assert.equal(c.notify("nav:students"), true);
  assert.equal(c.getSnapshot().activeStep.id, "c");
  c.next();
  assert.equal(c.getSnapshot().active, null);
  assert.equal(c.getProgressFor("intro").status, "completed");
  assert.ok(events.some((e) => e.name === "tour_completed" && e.tourId === "intro"));
  assert.ok(events.every((e) => !("email" in e) && !("userId" in e)), "analytics sem dados pessoais");
});

test("tour contextual só no primeiro acesso da tela", async () => {
  const { c } = makeController();
  await c.load({ id: "t1", role: "TRAINER" });
  c.setAutoStartDisabled(false);
  c.start("intro");
  c.skip();
  c.setScreen("students");
  assert.equal(c.getSnapshot().activeTour.id, "alunos");
  c.next();
  c.next();
  assert.equal(c.getProgressFor("alunos").status, "completed");
  c.setScreen("index");
  c.setScreen("students");
  assert.equal(c.getSnapshot().active, null);
});

test("pausar guarda o passo e retomar volta exatamente nele; reiniciar volta ao 1", async () => {
  const { c } = makeController();
  await c.load({ id: "t1", role: "TRAINER" });
  c.start("intro");
  c.next();
  c.pause();
  assert.equal(c.getProgressFor("intro").status, "paused");
  c.setScreen("index");
  assert.equal(c.getSnapshot().active, null, "pausado não reabre sozinho");
  c.start("intro");
  assert.equal(c.getSnapshot().active.stepIndex, 1);
  c.start("intro", { restart: true });
  assert.equal(c.getSnapshot().active.stepIndex, 0);
});

test("sair da tela suspende e voltar retoma o mesmo passo", async () => {
  const { c } = makeController();
  await c.load({ id: "t1", role: "TRAINER" });
  c.start("intro");
  c.skip();
  c.setScreen("students");
  c.next();
  assert.equal(c.getSnapshot().active.stepIndex, 1);
  c.setScreen("training");
  assert.equal(c.getSnapshot().active, null);
  assert.equal(c.getProgressFor("alunos").status, "in_progress");
  c.setScreen("students");
  assert.equal(c.getSnapshot().active.stepIndex, 1);
});

test("persistência por usuário e retomada após logout", async () => {
  const storage = memoryStorage();
  const a = makeController({ storage });
  await a.c.load({ id: "t1", role: "TRAINER" });
  a.c.start("intro");
  a.c.next();
  await tick();
  await a.c.unload();
  assert.equal(a.c.getSnapshot().user, null);
  assert.ok(storage.map.has("@test/onboarding/t1"));

  const b = makeController({ storage });
  await b.c.load({ id: "t2", role: "TRAINER" });
  assert.equal(b.c.getProgressFor("intro").status, "not_started", "outro usuário não herda progresso");
  await b.c.load({ id: "t1", role: "TRAINER" });
  b.c.setScreen("index");
  assert.equal(b.c.getSnapshot().active.tourId, "intro");
  assert.equal(b.c.getSnapshot().active.stepIndex, 1);
});

test("estado corrompido ou de outro usuário é ignorado", () => {
  assert.equal(engine.parseState("{lixo", "u"), null);
  assert.equal(engine.parseState(JSON.stringify({ schema: 1, userId: "x", tours: {} }), "u"), null);
  assert.ok(engine.parseState(JSON.stringify({ schema: 1, userId: "u", tours: {}, updatedAt: 1 }), "u"));
});

test("versão nova do tour reabre como novidade", async () => {
  const { c, storage } = makeController();
  await c.load({ id: "t1", role: "TRAINER" });
  c.start("alunos");
  c.next();
  c.next();
  await tick();
  const v2 = REGISTRY.map((t) => (t.id === "alunos" ? { ...t, version: 2 } : t));
  const d = makeController({ storage, registry: v2 });
  await d.c.load({ id: "t1", role: "TRAINER" });
  const summary = engine.summarize(d.c.getSnapshot().tours, d.c.getSnapshot().state);
  assert.deepEqual(summary.whatsNew.map((i) => i.tour.id), ["alunos"]);
  assert.equal(d.c.getProgressFor("alunos").status, "not_started");
});

test("whatsNewSince usa a última versão do app vista", () => {
  const state = { ...engine.createEmptyState("u"), lastSeenAppVersion: "1.0.0" };
  const tour = { ...REGISTRY[1], whatsNewSince: "1.1.0" };
  assert.equal(engine.isWhatsNew(state, tour), true);
  assert.equal(engine.isWhatsNew({ ...state, lastSeenAppVersion: "1.1.0" }, tour), false);
  assert.equal(engine.compareVersions("1.10.0", "1.9.9"), 1);
});

test("merge local x remoto: vence o mais recente por tour", () => {
  const local = { schema: 1, userId: "u", updatedAt: 50, tours: {
    a: { status: "completed", stepIndex: 2, version: 1, updatedAt: 40 },
    b: { status: "in_progress", stepIndex: 1, version: 1, updatedAt: 10 } } };
  const remote = { schema: 1, userId: "u", updatedAt: 60, autoStartDisabled: true, tours: {
    a: { status: "in_progress", stepIndex: 0, version: 1, updatedAt: 20 },
    b: { status: "completed", stepIndex: 3, version: 1, updatedAt: 30 },
    c: { status: "skipped", stepIndex: 0, version: 1, updatedAt: 5 } } };
  const m = engine.mergeStates(local, remote);
  assert.equal(m.tours.a.status, "completed");
  assert.equal(m.tours.b.status, "completed");
  assert.equal(m.tours.c.status, "skipped");
  assert.equal(m.autoStartDisabled, true);
  assert.equal(engine.mergeStates(local, { ...remote, userId: "outro" }), local);
});

test("sincronização remota: pull mescla e push envia; falha de rede não quebra", async () => {
  const pushed = [];
  const remote = {
    pull: async () => ({ schema: 1, userId: "t1", updatedAt: 999999, tours: { intro: { status: "completed", stepIndex: 2, version: 1, updatedAt: 999999 } } }),
    push: async (s) => void pushed.push(s),
  };
  const { c } = makeController({ remote });
  await c.load({ id: "t1", role: "TRAINER" });
  assert.equal(c.getProgressFor("intro").status, "completed");
  c.start("alunos");
  await tick();
  assert.ok(pushed.length >= 1);

  const broken = { pull: async () => { throw new Error("offline"); }, push: async () => { throw new Error("offline"); } };
  const x = makeController({ remote: broken });
  await x.c.load({ id: "t1", role: "TRAINER" });
  x.c.start("intro");
  await tick();
  assert.equal(x.c.getSnapshot().active.tourId, "intro");
});

test("reiniciar todos reativa tutoriais automáticos", async () => {
  const { c } = makeController();
  await c.load({ id: "t1", role: "TRAINER" });
  c.setAutoStartDisabled(true);
  c.setScreen("students");
  assert.equal(c.getSnapshot().active, null);
  c.reset();
  assert.equal(c.getSnapshot().state.autoStartDisabled, false);
  c.setScreen("students");
  assert.equal(c.getSnapshot().activeTour.id, "intro");
});

test("registro mobile do DragonCorp é válido e coerente com perfis", () => {
  const ids = new Set();
  for (const tour of MOBILE_TOURS) {
    assert.ok(!ids.has(tour.id), `id duplicado ${tour.id}`);
    ids.add(tour.id);
    assert.ok(tour.steps.length > 0);
    assert.ok(tour.roles.every((r) => ["TRAINER", "STUDENT", "SUPER_ADMIN"].includes(r)));
    for (const s of tour.steps) {
      if (s.advanceOn === "action") assert.ok(s.actionEvent, `${tour.id}/${s.id} sem actionEvent`);
    }
  }
  const student = engine.filterToursForUser(MOBILE_TOURS, { id: "s", role: "STUDENT" }, "mobile");
  assert.ok(student.every((t) => !t.roles.length || t.roles.includes("STUDENT")));
  assert.ok(!student.some((t) => t.screen === "students"), "aluno não vê tour da carteira de alunos");
  const trainer = engine.filterToursForUser(MOBILE_TOURS, { id: "t", role: "TRAINER" }, "mobile");
  assert.ok(!trainer.some((t) => t.screen === "evolution"));
});

test("central agenda o tour e ele abre ao chegar na tela certa", async () => {
  const { c } = makeController();
  await c.load({ id: "t1", role: "TRAINER" });
  c.start("intro");
  c.skip();
  c.setScreen("outside");
  assert.equal(c.requestStart("alunos", { restart: true }), true);
  assert.equal(c.getSnapshot().active, null);
  c.setScreen("training");
  assert.equal(c.getSnapshot().active, null);
  c.setScreen("students");
  assert.equal(c.getSnapshot().activeTour.id, "alunos");
  assert.equal(c.requestStart("evolucao"), false, "sem permissão não agenda");
});

test("progresso local não enviado é reenviado ao carregar", async () => {
  const storage = memoryStorage();
  const a = makeController({ storage });
  await a.c.load({ id: "t1", role: "TRAINER" });
  a.c.start("intro");
  a.c.skip();
  await tick();
  const pushed = [];
  const remote = { pull: async () => null, push: async (s) => void pushed.push(s) };
  const b = makeController({ storage, remote });
  await b.c.load({ id: "t1", role: "TRAINER" });
  await tick();
  assert.equal(pushed.length, 1);
  assert.equal(pushed[0].tours.intro.status, "skipped");
});

test("permissão por passo e curinga '*' (admin)", () => {
  const reg = [{ id: "adm", module: "admin", title: "", description: "", screen: "*", roles: ["SUPPORT_ADMIN", "SUPER_ADMIN"], platforms: ["web"], version: 1,
    steps: [step("geral"), step("assin", { permissions: ["subscriptions:read"] }), step("usuarios", { permissions: ["users:read"] })] },
    { id: "fin", module: "assinaturas", title: "", description: "", screen: "/admin/subscriptions", roles: ["SUPPORT_ADMIN", "SUPER_ADMIN"], permissions: ["subscriptions:read"], platforms: ["web"], version: 1, steps: [step("s")] }];
  const support = engine.filterToursForUser(reg, { id: "a", role: "SUPPORT_ADMIN", permissions: ["users:read"] }, "web");
  assert.deepEqual(support.map((t) => t.id), ["adm"]);
  assert.deepEqual(support[0].steps.map((s) => s.id), ["geral", "usuarios"]);
  const sup = engine.filterToursForUser(reg, { id: "b", role: "SUPER_ADMIN", permissions: ["*"] }, "web");
  assert.deepEqual(sup.map((t) => t.id), ["adm", "fin"]);
  assert.equal(sup[0].steps.length, 3);
  assert.deepEqual(engine.filterToursForUser(reg, { id: "c", role: "TRAINER", permissions: ["*"] }, "web"), []);
});

test("métrica anônima: só concluído/pulado com id do módulo", async () => {
  const reg = [{ id: "intro", module: "inicio", title: "", description: "", screen: "*", platforms: ["mobile"], version: 1, steps: [step("a"), step("b")] }];
  assert.deepEqual(engine.toTourMetric({ name: "tour_completed", tourId: "intro", role: "TRAINER", platform: "mobile", stepId: "b", stepIndex: 1 }, reg), { event: "tour_completed", module: "inicio" });
  assert.deepEqual(engine.toTourMetric({ name: "tour_skipped", tourId: "intro", role: "TRAINER", platform: "mobile" }, reg), { event: "tour_skipped", module: "inicio" });
  for (const name of ["tour_started", "step_viewed", "tour_paused", "tour_resumed", "tour_reset"]) {
    assert.equal(engine.toTourMetric({ name, tourId: "intro", role: "TRAINER", platform: "mobile" }, reg), null);
  }
  assert.equal(engine.toTourMetric({ name: "tour_completed", tourId: "desconhecido", role: "TRAINER", platform: "mobile" }, reg), null);

  // fluxo real do controlador: pular e concluir geram exatamente duas métricas
  const { c, events } = makeController();
  await c.load({ id: "t1", role: "TRAINER" });
  const ids = c.getSnapshot().tours.map((t) => t.id);
  c.start(ids[0]);
  c.skip();
  c.start(ids[1]);
  for (let i = 0; i < 20 && c.getSnapshot().active; i += 1) c.next();
  const sent = events.map((e) => engine.toTourMetric(e, REGISTRY)).filter(Boolean);
  assert.equal(sent.length, 2);
  assert.deepEqual(Object.keys(sent[0]).sort(), ["event", "module"]);
  assert.equal(sent[0].event, "tour_skipped");
  assert.equal(sent[1].event, "tour_completed");
});
