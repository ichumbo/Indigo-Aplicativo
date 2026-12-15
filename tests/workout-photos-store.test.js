const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const Module = require("node:module");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const root = process.cwd();
const outDir = path.join(os.tmpdir(), "dragoncorp-workout-photos-tests");
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
try {
  execFileSync(
  process.platform === "win32" ? "npx.cmd" : "npx",
  ["tsc", "--outDir", outDir, "--module", "commonjs", "--target", "ES2020", "--skipLibCheck", "--esModuleInterop", "--noResolve", "--isolatedModules", path.join(root, "services", "workout-photos-store.ts")],
  { cwd: root, stdio: "ignore" }
  );
} catch {
  // --noResolve gera erros de tipo dos módulos externos; o JS é emitido mesmo assim
}
assert.ok(fs.existsSync(path.join(outDir, "workout-photos-store.js")), "compilação não emitiu o JS");

// Stubs: AsyncStorage em memória e expo-file-system com registro de cópias/exclusões
const storage = new Map();
const fsLog = { copies: [], deleted: [] };
let copyShouldFail = false;
class Directory {
  constructor(base, name) {
    this.uri = `${base.uri || base}/${name}`;
    this.exists = true;
  }
  create() {}
}
class File {
  constructor(base, name) {
    this.uri = name ? `${base.uri}/${name}` : base;
    this.exists = true;
  }
  async copy(dest) {
    if (copyShouldFail) throw new Error("no fs");
    fsLog.copies.push([this.uri, dest.uri]);
  }
  delete() {
    fsLog.deleted.push(this.uri);
  }
}
const stubs = {
  "@react-native-async-storage/async-storage": {
    __esModule: true,
    default: {
      getItem: async (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: async (k, v) => void storage.set(k, v),
    },
  },
  "expo-file-system": { Directory, File, Paths: { document: { uri: "file:///doc" } } },
};
const originalLoad = Module._load;
Module._load = function (request, ...rest) {
  if (stubs[request]) return stubs[request];
  return originalLoad.call(this, request, ...rest);
};

const store = require(path.join(outDir, "workout-photos-store.js"));

test("adiciona copiando para workout-photos e lista da mais recente", async () => {
  const a = await store.addWorkoutPhoto("s1", { sourceUri: "file:///tmp/a.jpg", takenAt: new Date(2026, 11, 10, 8) });
  const b = await store.addWorkoutPhoto("s1", { sourceUri: "file:///tmp/b.png", caption: "  Treino A  ", takenAt: new Date(2026, 11, 14, 19) });
  assert.match(a.uri, /^file:\/\/\/doc\/workout-photos\/wp-.*\.jpg$/);
  assert.match(b.uri, /\.png$/);
  assert.equal(b.caption, "Treino A");
  const list = await store.listWorkoutPhotos("s1");
  assert.deepEqual(list.map((p) => p.id), [b.id, a.id]);
  assert.ok(storage.has("@dragoncorp/workout_photos:s1"));
});

test("legenda limitada a 120 caracteres e vazia vira undefined", async () => {
  const long = await store.addWorkoutPhoto("s2", { sourceUri: "file:///x.jpg", caption: "x".repeat(200) });
  assert.equal(long.caption.length, 120);
  const empty = await store.addWorkoutPhoto("s2", { sourceUri: "file:///y.jpg", caption: "   " });
  assert.equal(empty.caption, undefined);
});

test("falha na cópia mantém a uri original", async () => {
  copyShouldFail = true;
  const p = await store.addWorkoutPhoto("s3", { sourceUri: "file:///tmp/c.jpg" });
  copyShouldFail = false;
  assert.equal(p.uri, "file:///tmp/c.jpg");
});

test("web: blob: vira data URL persistente e data: fica intacta", async () => {
  const png = Buffer.from("iVBORw0KGgo=", "base64");
  const realFetch = global.fetch;
  global.fetch = async () => ({ blob: async () => new Blob([png], { type: "image/png" }) });
  global.FileReader = class {
    readAsDataURL(blob) {
      blob.arrayBuffer().then((buf) => {
        this.result = `data:${blob.type};base64,${Buffer.from(buf).toString("base64")}`;
        this.onloadend();
      });
    }
  };
  const fromBlob = await store.addWorkoutPhoto("s4", { sourceUri: "blob:http://localhost/xyz" });
  assert.equal(fromBlob.uri, "data:image/png;base64,iVBORw0KGgo=");
  const data = await store.addWorkoutPhoto("s4", { sourceUri: "data:image/png;base64,AAAA" });
  assert.equal(data.uri, "data:image/png;base64,AAAA");
  global.fetch = realFetch;
  delete global.FileReader;
});

test("remove apaga metadado e arquivo próprio, sem tocar em uri externa", async () => {
  const [newest, older] = await store.listWorkoutPhotos("s1");
  await store.removeWorkoutPhoto("s1", older.id);
  assert.deepEqual((await store.listWorkoutPhotos("s1")).map((p) => p.id), [newest.id]);
  assert.ok(fsLog.deleted.includes(older.uri));
  const ext = (await store.listWorkoutPhotos("s3"))[0];
  await store.removeWorkoutPhoto("s3", ext.id);
  assert.ok(!fsLog.deleted.includes(ext.uri));
  assert.equal((await store.listWorkoutPhotos("s3")).length, 0);
});

test("dados corrompidos retornam lista vazia; filtro por mês", async () => {
  storage.set("@dragoncorp/workout_photos:bad", "{oops");
  assert.deepEqual(await store.listWorkoutPhotos("bad"), []);
  const photos = [
    { id: "1", uri: "u", takenAt: new Date(2026, 10, 30, 12).toISOString() },
    { id: "2", uri: "u", takenAt: new Date(2026, 11, 1, 12).toISOString() },
  ];
  assert.deepEqual(store.photosInMonth(photos, 2026, 11).map((p) => p.id), ["2"]);
  assert.equal(store.photoDateKey(photos[0].takenAt), "2026-11-30");
});
