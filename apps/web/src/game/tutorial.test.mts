import test from "node:test";
import assert from "node:assert/strict";
import {
  fresh,
  actions,
  next,
  matches,
  personal,
  input,
  signal,
  practice,
  stick,
  walk,
  rejected,
} from "./rules.mts";
import abi from "../chain/ConfidentialRelicEngine.abi.json" with { type: "json" };
test("wallet contract call shapes and transitions", () => {
  let p = fresh;
  for (const [i, name] of actions.entries()) {
    const choice = [2, 3, 6].includes(i) ? 3 : undefined;
    const args = input(p, choice);
    assert.equal(p.room, i);
    const types = abi.find((f) => f.name === name)?.inputs?.map((i) => i.type);
    assert.deepEqual(types, [
      ...(i ? ["uint64"] : []),
      ...(choice !== undefined ? ["bytes32", "bytes"] : []),
      ...([4, 5].includes(i) ? ["uint8"] : []),
    ]);
    if (i) assert.equal(args[0], p.nonce);
    if (i === 4 || i === 5) assert.equal(args[1], i + 1);
    const after = practice(p, choice);
    assert.ok(matches(next(p), [after.nonce, after.runs, after.room]));
    assert.ok(!matches(p, [after.nonce, after.runs, after.room]));
    p = after;
  }
  assert.equal(p.recovered, 1);
  assert.equal(p.nonce, 7n);
  assert.equal(p.cargo, false);
  assert.throws(() => input(p));
});
test("a wrong shrine earns nothing and attempt four is blocked", () => {
  let p = practice(fresh);
  for (let i = 0; i < 3; i++)
    for (const c of [undefined, 0, 0, undefined, undefined, 4, undefined])
      p = practice(p, c);
  assert.equal(p.recovered, 0);
  assert.throws(() => input(p));
});
test("archive resume needs consistent readings and legal input", () => {
  const vault = { ...fresh, room: 6 };
  assert.throws(() => input(vault, 3));
  assert.throws(() => input({ ...vault, west: 3, east: 3 }, 3));
  for (const i of [-1, 8, 2.2])
    assert.throws(() => input({ ...vault, west: 2, east: 1 }, i));
  for (let i = 0; i < 8; i++)
    assert.doesNotThrow(() =>
      input(
        {
          ...vault,
          west: Math.max(0, 3 - Math.abs(i - 2)),
          east: Math.max(0, 3 - Math.abs(i - 5)),
        },
        i,
      ),
    );
});
test("private reports reject absent or malformed values", () => {
  assert.equal(signal(0n), 0);
  assert.throws(() => signal(undefined));
  assert.throws(() => signal(4n));
  assert.equal(personal([2n, 99n, 1n, 2n, false]).xp, 99);
  assert.throws(() => personal([3n, 0n, 1n, 2n, false]));
  assert.throws(() => personal([3n, 0n, 0n, 1n, 0n]));
});
test("rejection differs from an unresolved transaction", () => {
  assert.ok(rejected({ cause: { code: 4001 } }));
  assert.ok(!rejected(new Error("timeout")));
});
test("touch dead centre and boundaries, rock and gate collisions", () => {
  assert.deepEqual(stick(0, 0), [0, 0]);
  assert.equal(Math.hypot(...stick(80, 60)), 1);
  assert.ok(!walk(0, -7, 1));
  assert.ok(!walk(-3, -4, 1));
  assert.ok(walk(0, -4, 1));
});
import { adjustDpr, initialDpr } from "./graphics.mts";
test("auto budgets mobile rendering and recovers within device ceiling", () => {
  assert.equal(initialDpr("Auto", true, 8, 3), 1);
  assert.equal(initialDpr("Auto", false, 2, 2), 0.75);
  assert.equal(initialDpr("High", false, 8, 3), 1.5);
  assert.equal(adjustDpr(0.625, 1, 15), 0.625);
  assert.equal(adjustDpr(0.75, 1, 58), 0.875);
  assert.equal(adjustDpr(1, 1, 60), 1);
});
import { journal, reconcile } from "../chain/journal.mts";
test("interrupted receipt survives reload and a stale release cannot clear a replacement", async () => {
  const db = new Map<string, string>();
  const store = {
    getItem: (k: string) => db.get(k) ?? null,
    setItem: (k: string, v: string) => db.set(k, v),
    removeItem: (k: string) => db.delete(k),
  };
  const j = journal(store, "player");
  j.record("0xaa");
  const resume = journal(store, "player");
  assert.equal(resume.pending(), "0xaa");
  let writes = 0;
  const send = async () => ++writes;
  await assert.rejects(resume.guard(fresh, async () => [0n, 0, 0], send));
  resume.record("0xbb");
  j.release("0xaa");
  assert.equal(resume.pending(), "0xbb");
  resume.release("0xbb");
  await assert.rejects(resume.guard(fresh, async () => [0n, 0, 1], send));
  assert.equal(writes, 0);
  await resume.guard(fresh, async () => [0n, 0, 0], send);
  assert.equal(writes, 1);
});
test("confirmation requires expected transition and matching canonical state", () => {
  assert.throws(() => reconcile([0n, 0, 1], [1n, 1, 2]));
  assert.throws(() => reconcile([1n, 1, 2], [1n, 1, 2], fresh));
  assert.equal(reconcile([0n, 0, 1], [0n, 0, 1], fresh).room, 1);
});
