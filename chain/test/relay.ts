import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { limits, reserve } from "../scripts/sessionRelay";
describe("Sponsor ledger", () => {
  it("caps all five reservations and refuses concurrent or restarted repeats", async () => {
    assert.equal(limits.gasLimit * limits.maxFeePerGas * 5n, 950000000000000n);
    const dir = await mkdtemp(join(tmpdir(), "session-"));
    try {
      const claim = () => reserve(dir, "0x" + "a".repeat(40) + "-1", "test");
      const result = await Promise.allSettled([claim(), claim()]);
      assert.equal(result.filter((x) => x.status === "fulfilled").length, 1);
      await assert.rejects(claim());
    } finally {
      await rm(dir, { recursive: true });
    }
  });
});
