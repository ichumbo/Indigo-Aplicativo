const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

test("painel web: ids de exercícios/séries não colidem no mesmo milissegundo", async () => {
  const { makeClientId } = await import(path.join(process.cwd(), "web", "frontend", "src", "utils", "ids.ts"));
  const ids = Array.from({ length: 500 }, () => makeClientId("s"));
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.every((id) => id.startsWith("s-")));
});
