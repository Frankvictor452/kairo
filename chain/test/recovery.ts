import assert from "node:assert/strict";
import { inferShrine, route } from "../scripts/clues";
import { playerBudget, PLAYER_CAP } from "../scripts/playerBudget";

describe("Phase 2C recovery safeguards", () => {
  it("solves every public clue pair and rejects inconsistent clues", () => {
    const pairs = [
      [1n, 0n],
      [2n, 0n],
      [3n, 0n],
      [2n, 1n],
      [1n, 2n],
      [0n, 3n],
      [0n, 2n],
      [0n, 1n],
    ];
    pairs.forEach(([a, b], i) => assert.equal(inferShrine(a, b), i));
    for (const pair of [
      [0n, 0n],
      [3n, 3n],
      [4n, 0n],
    ])
      assert.throws(() => inferShrine(pair[0], pair[1]));
  });
  it("reserves all five adjusted maximum charges and disallows a sixth", () => {
    const reserve = playerBudget(2n * PLAYER_CAP, route);
    assert.throws(() => reserve("register", 1n, 1n, 0n));
    for (const step of route.slice(0, 4))
      reserve(step, 1n, PLAYER_CAP / 10n, 0n);
    assert.throws(
      () => reserve("extract", 1n, PLAYER_CAP / 10n + 1n, 0n),
      /budget/,
    );
    reserve("extract", 1n, PLAYER_CAP / 10n, 0n);
    assert.throws(() => reserve("extract", 1n, 1n, 0n));
  });
});
