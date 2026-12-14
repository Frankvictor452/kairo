import assert from "node:assert/strict";
import { sessionQuote, deployCap } from "../scripts/sessionBudget";
describe("V2 deployment budget", () => {
  it("includes the buffer and rejects excess gas, fee spikes or missing quotes", () => {
    const q = sessionQuote(12862667n, 1043310n, 2n);
    assert.equal(q.gasLimit, 15435201n);
    assert.equal(q.maxFeePerGas, 3086620n);
    assert(q.budget <= deployCap);
    assert.throws(() => sessionQuote(12862667n, 8000000n, 2n));
    assert.throws(() => sessionQuote(14000000n, 1n, 2n));
    assert.throws(() => sessionQuote(1n, 0n, 1n));
  });
});
