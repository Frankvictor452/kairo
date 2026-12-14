import assert from "node:assert/strict";
import test from "node:test";
import {
  verifyTypedData,
  keccak256,
  zeroHash,
  toHex,
  serializeSignature,
} from "viem";
import { pilotFees, sessionKey, pilot } from "../chain/session.mts";
import { fresh } from "./rules.mts";
import { reconcile } from "../chain/journal.mts";

const engine = "0x1111111111111111111111111111111111111111",
  player = "0x2222222222222222222222222222222222222222";
test("session rollout stays disabled without a reviewed manifest", () =>
  assert.equal(pilot, undefined));
test("browser produces five scoped signatures with no wallet access", async () => {
  const key = sessionKey(engine, player, 1);
  assert.deepEqual(Object.keys(key), ["address", "step"]);
  const grant = [key.address, 1800n, 1n] as const;
  for (let room = 2; room <= 6; room++) {
    const p = { ...fresh, room, runs: 1, nonce: BigInt(room - 1) };
    const scan = room === 4 || room === 5;
    const handle = scan ? zeroHash : keccak256(toHex(room)),
      proof = scan ? ("0x" as const) : toHex(room);
    const step = await key.step(p, grant, 12n, handle, proof);
    const signature = serializeSignature({
      r: step.r,
      s: step.s,
      v: BigInt(step.v),
    });
    const valid = (chainId: number) =>
      verifyTypedData({
        address: key.address,
        signature,
        domain: {
          name: "KAIRO",
          version: "2",
          chainId,
          verifyingContract: engine,
        },
        primaryType: "Step",
        types: {
          Step: [
            { name: "player", type: "address" },
            { name: "level", type: "uint8" },
            { name: "run", type: "uint8" },
            { name: "epoch", type: "uint64" },
            { name: "nonce", type: "uint64" },
            { name: "room", type: "uint8" },
            { name: "handle", type: "bytes32" },
            { name: "proofHash", type: "bytes32" },
          ],
        },
        message: {
          player,
          level: 1,
          run: 1,
          epoch: 1n,
          nonce: p.nonce,
          room,
          handle,
          proofHash: keccak256(proof),
        },
      });
    assert.equal(await valid(11155111), true);
    assert.equal(await valid(1), false);
    await assert.rejects(key.step(p, grant, 1740n, handle, proof));
    await assert.rejects(
      key.step({ ...p, nonce: 0n }, grant, 12n, handle, proof),
    );
    await assert.rejects(
      sessionKey(engine, player, 1).step(p, grant, 12n, handle, proof),
    );
  }
  await assert.rejects(
    key.step({ ...fresh, room: 7, nonce: 6n, runs: 1 }, grant, 12n),
  );
});
test("combined entry reconciles only with a confirmed first crossing", () => {
  const entry = [1n, 1, 2] as const;
  assert.equal(reconcile(entry, entry, { ...fresh, room: 1 }).room, 2);
  assert.throws(() => reconcile(entry, [2n, 1, 3], { ...fresh, room: 1 }));
});
test("pilot asks for at most 0.0001 ETH per owner write", () => {
  assert.equal(pilotFees(4000000n, 12000000n, 1n).maxFeePerGas, 25000000n);
  assert.throws(() => pilotFees(4000001n, 12000000n, 1n));
  assert.throws(() => pilotFees(1n, null, 1n));
});
