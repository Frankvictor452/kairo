import assert from "node:assert/strict";
import { checkBudget, MAX_WEI } from "../scripts/budget";

describe("Sepolia deployment budget", () => {
  it("accepts exactly 0.01 ETH and rejects one wei more", () => {
    assert.equal(checkBudget(1n, MAX_WEI, 1n, MAX_WEI), 10n ** 16n);
    assert.throws(
      () => checkBudget(1n, MAX_WEI + 1n, 1n, 2n * MAX_WEI),
      /exceeds/,
    );
  });
  it("rejects a quote pushed over budget by the gas buffer", () => {
    assert.throws(
      () => checkBudget(1200000n, 9_000_000_000n, 1n, 2n * MAX_WEI),
      /exceeds/,
    );
  });
  it("rejects invalid or underfunded quotes", () => {
    assert.throws(() => checkBudget(1n, 2n, 3n, 4n), /Invalid/);
    assert.throws(() => checkBudget(5n, 2n, 1n, 9n), /Insufficient/);
  });
});
