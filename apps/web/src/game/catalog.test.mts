import assert from "node:assert/strict";
import test from "node:test";
import { catalog, buildCatalog } from "./catalog.mts";
test("no levels ship in Phase 1", () => assert.equal(catalog.size, 0));
test("supports 500 distinct slots", () => {
  const all = buildCatalog(
    Array.from({ length: 500 }, (_, i) => ({ id: i + 1, revision: 1 })),
  );
  assert.equal(all.size, 500);
  assert.ok(Object.isFrozen(all.get(500)));
  assert.equal(all.get(501), undefined);
});
test("rejects invalid content", () => {
  const first = { id: 1, revision: 1 };
  for (const id of [0, 1.1, 501, NaN])
    assert.throws(() => buildCatalog([{ ...first, id }]));
  const extra = { ...first, unknown: true };
  for (const entries of [[first, first], [extra], [{ ...first, revision: 0 }]])
    assert.throws(() => buildCatalog(entries));
});
