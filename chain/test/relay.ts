import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  limits,
  reserve,
  throttle,
  pilotSlot,
  relayServer,
} from "../scripts/sessionRelay";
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
it("serves pilot readiness without accepting any preflight submissions", async () => {
  const origin = "https://playkairo.vercel.app";
  const server = relayServer(origin, "engine", "sponsor", "test-volume");
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const addr = server.address();
    assert(addr && typeof addr === "object");
    const base = "http://127.0.0.1:" + addr.port;
    assert.equal(
      (await (await fetch(base + "/health")).json()).mode,
      "preflight",
    );
    const pre = await fetch(base + "/session", {
      method: "OPTIONS",
      headers: { origin },
    });
    assert.equal(pre.status, 204);
    assert.equal(pre.headers.get("access-control-allow-origin"), origin);
    assert.equal(
      (
        await fetch(base + "/session", {
          method: "OPTIONS",
          headers: { origin: "https://playkairo" },
        })
      ).status,
      403,
    );
    assert.equal(
      (await fetch(base + "/session", { method: "POST", headers: { origin } }))
        .status,
      503,
    );
  } finally {
    server.close();
  }
});
