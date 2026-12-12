import assert from "node:assert/strict";
import { ethers, fhevm } from "hardhat";
import { FhevmType } from "@fhevm/hardhat-plugin";
import type { Contract, Signer, ContractTransactionResponse } from "ethers";

// Hardhat can return raw custom-error selectors without ABI names.
const revert = (name: string) =>
  new RegExp(name + "|" + ethers.id(name + "()").slice(0, 10));
const band = (slot: number, anchor: number) =>
  Math.max(0, 3 - Math.abs(slot - anchor));
const slots = Array.from({ length: 8 }, (_, i) => i);
function solve(west: number, east: number) {
  const matches = slots.filter(
    (i) => band(i, 2) === west && band(i, 5) === east,
  );
  assert.equal(matches.length, 1);
  return matches[0];
}

async function setup() {
  assert.ok(fhevm.isMock);
  const [alice, bob] = await ethers.getSigners();
  const deployment = await ethers.deployContract("ConfidentialRelicEngine");
  await deployment.waitForDeployment();
  const address = await deployment.getAddress();
  await fhevm.assertCoprocessorInitialized(address, "ConfidentialRelicEngine");
  const game: Contract = await ethers.getContractAt(
    "ConfidentialRelicEngine",
    address,
    alice,
  );
  const other: Contract = await ethers.getContractAt(
    "ConfidentialRelicEngine",
    address,
    bob,
  );
  const read8 = async (handle: string, user: Signer = alice) =>
    Number(
      await fhevm.userDecryptEuint(FhevmType.euint8, handle, address, user),
    );
  const read16 = async (handle: string) =>
    Number(
      await fhevm.userDecryptEuint(FhevmType.euint16, handle, address, alice),
    );
  const input = async (v: number, user = alice) => {
    const encrypted = await fhevm
      .createEncryptedInput(address, user.address)
      .add8(v)
      .encrypt();
    return [encrypted.handles[0], encrypted.inputProof] as const;
  };
  // Read only ciphertext handles at mapping slot zero. No production secret getter.
  const base = BigInt(
    ethers.solidityPackedKeccak256(
      ["uint256", "uint256"],
      [BigInt(alice.address), 0],
    ),
  );
  const layout = () =>
    Promise.all(
      [0n, 1n, 2n].map((i) => ethers.provider.getStorage(address, base + i)),
    );
  const stats = async () => {
    const r = await game.report();
    return [
      await read8(r.health),
      await read16(r.experience),
      await read16(r.recovered),
      await read16(r.nextLevel),
      await fhevm.userDecryptEbool(r.carrying, address, alice),
    ];
  };
  return { game, other, bob, address, input, read8, layout, stats, alice };
}

describe("Confidential Relic Engine (local FHEVM mock only)", function () {
  this.timeout(120000);
  it("has a unique solution for all eight bounded layouts", () => {
    for (const i of slots) assert.equal(solve(band(i, 2), band(i, 5)), i);
  });
  it("binds registration, secrets, personal outputs and proofs to the right account", async () => {
    const { game, other, bob, address, input, read8, layout, stats, alice } =
      await setup();
    await assert.rejects(game.startRun(0), revert("WrongStep"));
    await game.register();
    await assert.rejects(game.register(), revert("WrongStep"));
    assert.deepEqual(await stats(), [3, 0, 0, 1, false]);
    await game.startRun(0);
    await assert.rejects(
      other.crossTrap(1, ...(await input(1, bob))),
      revert("WrongStep"),
    );
    await other.register();
    await other.startRun(0);
    const handles = await layout();
    const acl = new ethers.Contract(
      "0x50157CFfD6bBFA2DECe204a89ec419c23ef5755D",
      [
        "function persistAllowed(bytes32,address) view returns(bool)",
        "function isAllowedForDecryption(bytes32) view returns(bool)",
      ],
      ethers.provider,
    );
    for (const h of handles) {
      assert.notEqual(h, ethers.ZeroHash);
      assert.equal(await acl.persistAllowed(h, address), true);
      assert.equal(await acl.isAllowedForDecryption(h), false);
      for (const user of [alice, bob]) {
        assert.equal(await acl.persistAllowed(h, user.address), false);
        await assert.rejects(
          read8(h, user),
          /allow|permission|authorized|decrypt/i,
        );
      }
    }
    const r = await game.report();
    for (const h of [r.experience, r.recovered, r.nextLevel]) {
      assert.equal(await acl.persistAllowed(h, bob.address), false);
      await assert.rejects(
        fhevm.userDecryptEuint(FhevmType.euint16, h, address, bob),
        /allow|permission|authorized|decrypt/i,
      );
    }
    await assert.rejects(
      fhevm.userDecryptEbool(r.carrying, address, bob),
      /allow|permission|authorized|decrypt/i,
    );
    await assert.rejects(
      read8(r.health, bob),
      /allow|permission|authorized|decrypt/i,
    );
    await assert.rejects(
      game.crossTrap(1, handles[0], "0x"),
      revert("InvalidInput"),
    );
    await assert.rejects(game.crossTrap(1, ...(await input(0, bob))));
    const choice = await input(0);
    await game.crossTrap(1, ...choice);
    await assert.rejects(
      game.faceGuardian(1, ...(await input(2))),
      revert("WrongStep"),
    );
    await assert.rejects(
      game.faceGuardian(2, ...choice),
      revert("InvalidInput"),
    );
    await game.faceGuardian(2, ...(await input(2)));
    await game.moveAndScan(3, 5);
    const signal = (await game.report()).signal;
    await assert.rejects(
      read8(signal, bob),
      /allow|permission|authorized|decrypt/i,
    );
    assert.equal(await acl.isAllowedForDecryption(signal), false);
    assert.equal((await other.status()).nonce, 1n);
  });

  it("solves through authorized scans, validates movement and awards exactly once", async () => {
    const { game, input, layout, read8, stats } = await setup();
    let gas = 0n,
      hcu = 0,
      peak = 0;
    async function measure(call: Promise<ContractTransactionResponse>) {
      const receipt = await (await call).wait();
      assert.ok(receipt);
      const cost = fhevm.computeTransactionHCU(receipt);
      gas += receipt.gasUsed;
      hcu += cost.globalHCU;
      peak = Math.max(peak, cost.maxHCUDepth);
    }
    await measure(game.register());
    await measure(game.startRun(0));
    const original = await layout();
    await assert.rejects(game.moveAndScan(1, 5), revert("WrongStep"));
    await measure(game.crossTrap(1, ...(await input(0))));
    await measure(game.faceGuardian(2, ...(await input(1))));
    await assert.rejects(game.moveAndScan(3, 6), revert("WrongStep"));
    await assert.rejects(
      game.collect(3, ...(await input(0))),
      revert("WrongStep"),
    );
    await measure(game.moveAndScan(3, 5));
    const west = await read8((await game.report()).signal);
    await assert.rejects(game.moveAndScan(4, 5), revert("WrongStep"));
    await measure(game.moveAndScan(4, 6));
    const slot = solve(west, await read8((await game.report()).signal));
    await assert.rejects(game.moveAndScan(5, 6), revert("WrongStep"));
    await assert.rejects(game.extract(5), revert("WrongStep"));
    await measure(game.collect(5, ...(await input(slot))));
    const hp = await read8((await game.report()).health);
    assert.deepEqual(await stats(), [hp, 0, 0, 1, true]);
    await assert.rejects(
      game.collect(6, ...(await input(slot))),
      revert("WrongStep"),
    );
    await measure(game.extract(6));
    console.log(
      "8 mock transactions: gas",
      gas.toString(),
      "HCU",
      hcu,
      "peak depth",
      peak,
    );
    assert.deepEqual(await stats(), [hp, 97 + hp, 1, 2, false]);
    await assert.rejects(game.extract(6), revert("WrongStep"));
    await game.startRun(7);
    assert.deepEqual(await layout(), original);
    await game.crossTrap(8, ...(await input(2)));
    await game.faceGuardian(9, ...(await input(0)));
    await game.moveAndScan(10, 5);
    await game.moveAndScan(11, 6);
    await game.collect(12, ...(await input(slot)));
    assert.equal((await stats())[4], false);
    await game.extract(13);
    assert.deepEqual(await stats(), [hp, 97 + hp, 1, 2, false]);
  });

  it("keeps successful and unsuccessful extraction traces uniform in the mock", async () => {
    const { game, other, alice, bob, input, read8 } = await setup();
    const traces = [];
    for (const [engine, user] of [
      [game, alice],
      [other, bob],
    ] as const) {
      await engine.register();
      await engine.startRun(0);
      await engine.crossTrap(1, ...(await input(0, user)));
      await engine.faceGuardian(2, ...(await input(2, user)));
      await engine.moveAndScan(3, 5);
      const west = await read8((await engine.report()).signal, user);
      await engine.moveAndScan(4, 6);
      const slot = solve(
        west,
        await read8((await engine.report()).signal, user),
      );
      const expected = user === alice;
      const pickup = await engine.collect(
        5,
        ...(await input(expected ? slot : (slot + 1) % 8, user)),
      );
      const pickupReceipt = await pickup.wait();
      const exit = await engine.extract(6);
      const exitReceipt = await exit.wait();
      const score = await fhevm.userDecryptEuint(
        FhevmType.euint16,
        (await engine.report()).recovered,
        await engine.getAddress(),
        user,
      );
      assert.equal(score, expected ? 1n : 0n);
      traces.push(
        [pickupReceipt, exitReceipt].map((receipt) => ({
          hcu: fhevm.computeTransactionHCU(receipt).globalHCU,
          topics: receipt.logs.map(
            (log: { topics: string[] }) => log.topics[0],
          ),
        })),
      );
    }
    assert.deepEqual(traces[0], traces[1]);
  });

  it("resolves damage, misses, invalid paths and bounded retries without rerolling", async () => {
    const { game, input, layout, stats } = await setup();
    await game.register();
    await game.startRun(0);
    const original = await layout();
    // Privileged mock oracle for test assertions only. Never used by the solver.
    const observed: number[] = [];
    for (const h of original)
      observed.push(
        Number(await fhevm.debugger.decryptEuint(FhevmType.euint8, h)),
      );
    const [slot, trap, weakness] = observed;
    assert.ok(slot < 8 && trap < 4 && weakness < 4);
    for (const n of [0, 7, 14]) {
      if (n) await game.startRun(n);
      assert.deepEqual(await layout(), original);
      await game.crossTrap(
        n + 1,
        ...(await input(n === 0 ? trap : n === 7 ? 255 : (trap + 1) % 4)),
      );
      assert.equal((await stats())[0], n === 0 ? 2 : 3);
      await game.faceGuardian(
        n + 2,
        ...(await input(n === 0 ? (weakness + 1) % 4 : weakness)),
      );
      await game.moveAndScan(n + 3, 5);
      await game.moveAndScan(n + 4, 6);
      await game.collect(
        n + 5,
        ...(await input(n === 0 ? (slot + 1) % 8 : n === 7 ? slot : 255)),
      );
      await game.extract(n + 6);
      assert.deepEqual(await stats(), [n === 0 ? 1 : 3, 0, 0, 1, false]);
    }
    await assert.rejects(game.startRun(21), revert("RunLimit"));
  });
});
