// Sequência, meta semanal, medalhas, recordes, volume e lembrete do aluno.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const ts = require("typescript");

function load(file, mocks = {}) {
  const src = fs.readFileSync(path.join(__dirname, "..", "services", file), "utf8");
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const mod = { exports: {} };
  const req = (name) => (name in mocks ? mocks[name] : require(name));
  new Function("module", "exports", "require", js)(mod, mod.exports, req);
  return mod.exports;
}

const s = load("student-streak-service.ts");
// 2026-12-13 é domingo; semana começa segunda 2026-12-07
const today = new Date(2026, 11, 13, 10, 0);

test("descanso tolerado depende da frequência", () => {
  assert.equal(s.getAllowedRestDays(3), 2);
  assert.equal(s.getAllowedRestDays(4), 1);
  assert.equal(s.getAllowedRestDays(2), 3);
  assert.equal(s.getAllowedRestDays(7), 1);
});

test("sequência tolera descanso planejado e conta dias de treino", () => {
  const r = s.calculateStreakSummary({ dates: ["2026-12-07", "2026-12-09", "2026-12-11", "2026-12-13T08:00:00"], frequencyPerWeek: 3, today });
  assert.equal(r.currentStreak, 4);
  assert.equal(r.trainedToday, true);
  assert.equal(r.weeklyDone, 4);
  assert.equal(r.weeklyTarget, 3);
  assert.equal(r.weeklyPercent, 100);
});

test("sequência quebra quando a pausa passa do tolerado", () => {
  // 4x/semana tolera 1 dia; 01,02,03 e depois pausa de 3 dias, volta 07,08
  const r = s.calculateStreakSummary({ dates: ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-07", "2026-12-08"], frequencyPerWeek: 4, today: new Date(2026, 11, 9) });
  assert.equal(r.currentStreak, 2);
  assert.equal(r.bestStreak, 3);
});

test("sequência zera se o aluno sumiu, mas hoje em aberto não quebra", () => {
  const aberta = s.calculateStreakSummary({ dates: ["2026-12-10", "2026-12-11"], frequencyPerWeek: 4, today }); // descanso só sábado
  assert.equal(aberta.currentStreak, 2);
  const quebrada = s.calculateStreakSummary({ dates: ["2026-12-08", "2026-12-09"], frequencyPerWeek: 4, today });
  assert.equal(quebrada.currentStreak, 0);
  assert.equal(quebrada.bestStreak, 2);
});

test("datas repetidas no mesmo dia e datas futuras não contam", () => {
  const r = s.calculateStreakSummary({ dates: ["2026-12-13", "2026-12-13T20:00:00", "2026-12-20", null, "lixo"], frequencyPerWeek: 3, today });
  assert.equal(r.totalTrainingDays, 1);
});

test("meta semanal parcial", () => {
  const r = s.calculateStreakSummary({ dates: ["2026-12-05", "2026-12-08"], frequencyPerWeek: 4, today });
  assert.equal(r.weeklyDone, 1);
  assert.equal(r.weeklyPercent, 25);
});

test("medalhas conquistadas e bloqueadas, com novas medalhas no diff", () => {
  const days = Array.from({ length: 10 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`);
  const before = s.calculateStreakSummary({ dates: days.slice(0, 9), frequencyPerWeek: 3, today });
  const after = s.calculateStreakSummary({ dates: days, frequencyPerWeek: 3, today });
  const earned = (r) => r.medals.filter((m) => m.earned).map((m) => m.id).sort();
  assert.deepEqual(earned(after), ["first_workout", "perfect_week", "streak_3", "streak_7", "total_10"]);
  assert.equal(after.medals.find((m) => m.id === "total_25").earned, false);
  assert.deepEqual(s.diffNewMedals(before, after).map((m) => m.id), ["total_10"]);
  assert.equal(after.medals.find((m) => m.id === "streak_3").earnedOn, "2026-11-03");
  assert.equal(s.latestMedals(after, 1)[0].id, "total_10");
});

test("sem histórico: nenhuma medalha", () => {
  const r = s.calculateStreakSummary({ dates: [], today });
  assert.equal(r.currentStreak, 0);
  assert.equal(r.medals.every((m) => !m.earned), true);
});

test("datas a partir do histórico usam só execuções concluídas", () => {
  const dates = s.trainingDatesFromHistory({
    executions: [
      { status: "completed", startedAt: "2026-12-10T10:00:00", finishedAt: "2026-12-10T11:00:00" },
      { status: "interrupted", startedAt: "2026-12-11T10:00:00" },
    ],
    checkinDateKeys: ["2026-12-12"],
  });
  assert.deepEqual(dates, ["2026-12-10T11:00:00", "2026-12-12"]);
});

const set = (o) => ({ exerciseId: "supino", exerciseName: "Supino", loadUnit: "kg", completed: true, warmup: false, ...o });

test("volume soma reps x carga e ignora aquecimento, incompletas e sem carga", () => {
  const v = s.calculateWorkoutVolume([
    set({ executedLoad: 40, executedReps: 10 }),
    set({ executedLoad: 40, executedReps: 8 }),
    set({ executedLoad: 20, executedReps: 15, warmup: true }),
    set({ executedLoad: 50, executedReps: 5, completed: false }),
    set({ executedReps: 12, loadUnit: "bodyweight" }),
    set({ executedLoad: 100, executedReps: 1, loadUnit: "lb" }),
  ]);
  assert.equal(v, 400 + 320 + 45);
});

test("recorde só quando supera a melhor carga anterior do exercício", () => {
  const previous = [set({ executedLoad: 40, executedReps: 10 }), set({ exerciseId: "agacho", exerciseName: "Agacho", executedLoad: 80, executedReps: 8 })];
  const current = [
    set({ executedLoad: 42.5, executedReps: 8 }),
    set({ exerciseId: "agacho", exerciseName: "Agacho", executedLoad: 80, executedReps: 10 }),
    set({ exerciseId: "remada", exerciseName: "Remada", executedLoad: 60, executedReps: 10 }),
  ];
  assert.deepEqual(s.detectPersonalRecords(current, previous), [
    { exerciseId: "supino", exerciseName: "Supino", previousBestKg: 40, newBestKg: 42.5 },
  ]);
});

test("texto de compartilhar sem emoji", () => {
  const text = s.buildWorkoutShareText({
    workoutName: "Treino A",
    durationMinutes: 75,
    volumeKg: 5230,
    records: [{ exerciseId: "x", exerciseName: "Supino", previousBestKg: 40, newBestKg: 42.5 }],
    streak: 4,
    newMedals: [{ title: "3 seguidos" }],
  });
  assert.match(text, /Tempo: 1h 15min/);
  assert.match(text, /Supino: 42.5 kg/);
  assert.match(text, /Sequência: 4 treinos seguidos/);
  assert.doesNotMatch(text, /\p{Extended_Pictographic}/u);
});

// ---------- lembrete ----------
function reminderEnv({ permission = "granted", platform = "ios" } = {}) {
  const store = new Map();
  const scheduled = [];
  const cancelled = [];
  let requested = 0;
  const Notifications = {
    AndroidImportance: { DEFAULT: 3 },
    SchedulableTriggerInputTypes: { WEEKLY: "weekly" },
    getPermissionsAsync: async () => ({ status: requested ? permission : "undetermined" }),
    requestPermissionsAsync: async () => {
      requested += 1;
      return { status: permission };
    },
    setNotificationChannelAsync: async () => undefined,
    scheduleNotificationAsync: async (req) => {
      scheduled.push(req);
      return `id-${scheduled.length}`;
    },
    cancelScheduledNotificationAsync: async (id) => {
      cancelled.push(id);
    },
  };
  const mod = load("student-reminder-service.ts", {
    "@react-native-async-storage/async-storage": {
      default: {
        getItem: async (k) => store.get(k) ?? null,
        setItem: async (k, v) => void store.set(k, v),
      },
    },
    "expo-notifications": Notifications,
    "react-native": { Platform: { OS: platform } },
  });
  return { mod, store, scheduled, cancelled, requested: () => requested };
}

test("lembrete agenda um semanal por dia, pede permissão só ao ativar e persiste", async () => {
  const env = reminderEnv();
  const off = await env.mod.applyReminderPrefs("a1", { enabled: false, days: [1, 3], hour: 7, minute: 30 });
  assert.equal(off.ok, true);
  assert.equal(env.requested(), 0);
  assert.equal(env.scheduled.length, 0);

  const on = await env.mod.applyReminderPrefs("a1", { enabled: true, days: [5, 1, 1], hour: 7, minute: 30 });
  assert.equal(on.ok, true);
  assert.equal(env.requested(), 1);
  assert.deepEqual(env.scheduled.map((r) => r.trigger), [
    { type: "weekly", weekday: 2, hour: 7, minute: 30, channelId: "reminders" },
    { type: "weekly", weekday: 6, hour: 7, minute: 30, channelId: "reminders" },
  ]);
  env.scheduled.forEach((r) => assert.doesNotMatch(r.content.body + r.content.title, /\p{Extended_Pictographic}/u));
  const saved = await env.mod.loadReminderPrefs("a1");
  assert.deepEqual(saved.scheduledIds, ["id-1", "id-2"]);
  assert.equal(saved.enabled, true);

  await env.mod.applyReminderPrefs("a1", { ...saved, enabled: false });
  assert.deepEqual(env.cancelled, ["id-1", "id-2"]);
  assert.equal((await env.mod.loadReminderPrefs("a1")).enabled, false);
});

test("lembrete com permissão negada fica desligado", async () => {
  const env = reminderEnv({ permission: "denied" });
  const r = await env.mod.applyReminderPrefs("a2", { enabled: true, days: [2], hour: 18, minute: 0 });
  assert.equal(r.ok, false);
  assert.equal(r.reason, "permission_denied");
  assert.equal(r.prefs.enabled, false);
  assert.equal(env.scheduled.length, 0);
});

test("lembrete no web não agenda nada", async () => {
  const env = reminderEnv({ platform: "web" });
  assert.equal(env.mod.isReminderSupported(), false);
  const r = await env.mod.applyReminderPrefs("a3", { enabled: true, days: [2], hour: 18, minute: 0 });
  assert.equal(r.reason, "unsupported");
  assert.equal(env.requested(), 0);
});

test("lembrete sem dias não ativa", async () => {
  const env = reminderEnv();
  const r = await env.mod.applyReminderPrefs("a4", { enabled: true, days: [], hour: 18, minute: 0 });
  assert.equal(r.reason, "no_days");
});
