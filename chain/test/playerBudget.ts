import assert from "node:assert/strict";
import { playerBudget, PLAYER_CAP } from "../scripts/playerBudget";
describe("Phase 2B spending limit", () => {
  it("bounds the sum after gas rounding and forbids replay", () => {
    assert.equal(PLAYER_CAP, 10n ** 15n);
    const reserve = playerBudget(2n * PLAYER_CAP);
    const first = reserve("register", 1n, 1n, 0n);
    assert.equal(first.gasLimit, 2n);
    assert.equal(first.value, 0n);
    assert.throws(() => reserve("register", 1n, 1n, 0n));
    reserve("startRun", 5n, 1n, 1n);
    assert.throws(
      () => reserve("crossTrap", 1n, (PLAYER_CAP - 8n) / 2n + 1n, 0n),
      /budget/,
    );
    reserve("crossTrap", 1n, (PLAYER_CAP - 8n) / 2n, 0n);
    assert.throws(() => reserve("crossTrap", 1n, 1n, 0n));
  });
  it("rejects insufficient funds and invalid fee quotes", () => {
    const reserve = playerBudget(10n);
    assert.throws(() => reserve("register", 10n, 1n, 0n), /budget/);
    assert.throws(() => reserve("register", 1n, 1n, 2n), /quote/);
  });
});
