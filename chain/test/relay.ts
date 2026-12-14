import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { limits, reserve, throttle, pilotSlot } from "../scripts/sessionRelay";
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
it("restricts the pilot to one player and five absolute slots", () => {
  const player = "0x" + "1".repeat(40);
  assert.equal(pilotSlot(player, player, 5), player + "-5");
  for (const nonce of [0, 1.5, 6, 8, 15])
    assert.throws(() => pilotSlot(player, player, nonce));
  assert.throws(() => pilotSlot(player, "0x" + "2".repeat(40), 1));
});
it("sheds excess traffic before expensive RPC simulation", () => {
  const allow = throttle();
  for (let i = 0; i < 20; i++) assert(allow(1));
  assert(!allow(500));
  assert(allow(61000));
});
