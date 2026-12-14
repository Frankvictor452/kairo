import assert from "node:assert/strict";
import { ethers, fhevm } from "hardhat";
import { FhevmType } from "@fhevm/hardhat-plugin";
import { limits } from "../scripts/sessionRelay";
import type { Contract } from "ethers";

async function setup() {
  assert.ok(fhevm.isMock);
  const [owner, sponsor, outsider] = await ethers.getSigners();
  const key = ethers.Wallet.createRandom();
  const deployment = await ethers.deployContract("SessionRelicEngine", [
    sponsor.address,
  ]);
  const address = await deployment.getAddress();
  const game: Contract = await deployment.waitForDeployment();
  const relay: Contract = game.connect(sponsor) as Contract;
  const foreign = game.connect(outsider) as Contract;
  const read = async (h: string, user = owner) =>
    Number(await fhevm.userDecryptEuint(FhevmType.euint8, h, address, user));
  const seal = async (choice: number, user = owner) => {
    const data = await fhevm
      .createEncryptedInput(address, user.address)
      .add8(choice)
      .encrypt();
    return [
      ethers.hexlify(data.handles[0]),
      ethers.hexlify(data.inputProof),
    ] as const;
  };
  const sign = async (
    [handle, proof]: readonly string[] = [ethers.ZeroHash, "0x"],
    signer = key,
    chainId = 31337,
  ) => {
    const [nonce, run, room] = await game.status();
    const { epoch } = await game.sessions(owner.address);
    const signature = ethers.Signature.from(
      await signer.signTypedData(
        { name: "KAIRO", version: "2", chainId, verifyingContract: address },
        {
          Step: [
            "address player",
            "uint8 level",
            "uint8 run",
            "uint64 epoch",
            "uint64 nonce",
            "uint8 room",
            "bytes32 handle",
            "bytes32 proofHash",
          ].map((pair) => {
            const [type, name] = pair.split(" ");
            return { type, name };
          }),
        },
        {
          player: owner.address,
          level: 1,
          run,
          epoch,
          nonce,
          room,
          handle,
          proofHash: ethers.keccak256(proof),
        },
      ),
    );
    return [
      owner.address,
      nonce,
      handle,
      proof,
      signature.v,
      signature.r,
      signature.s,
    ] as const;
  };
  await game.enter(0, key.address);
  return {
    game,
    relay,
    foreign,
    owner,
    sponsor,
    sign,
    key,
    seal,
    read,
    address,
  };
}
const fees = { gasPrice: 100000000n, gasLimit: 1900000n };
describe("Scoped tutorial (local FHEVM mock)", function () {
  this.timeout(120000);
  beforeEach(async () => {
    await ethers.provider.send("hardhat_setNextBlockBaseFeePerGas", ["0x1"]);
  });
  it("combines registration and entry, accepts five steps and reserves extraction to the owner", async () => {
    const { game, relay, foreign, owner, sponsor, seal, sign, read, address } =
      await setup();
    assert.deepEqual([...(await game.status())], [1n, 1n, 2n]);
    await assert.rejects(game.enter(1, owner.address));
    const play = async (c?: number) => {
      const args = await sign(c === undefined ? undefined : await seal(c));
      const gas = await relay.play.estimateGas(...args, limits);
      assert.ok(gas * 12n <= limits.gasLimit * 10n);
      await (await relay.play(...args, limits)).wait();
      await assert.rejects(relay.play.staticCall(...args, fees));
    };
    await play(2);
    await play(1);
    const { health } = await game.report();
    assert.ok((await read(health)) >= 1);
    await assert.rejects(read(health, sponsor));
    const base = BigInt(
      ethers.solidityPackedKeccak256(
        ["uint256", "uint256"],
        [BigInt(owner.address), 0],
      ),
    );
    for (const i of [0n, 1n, 2n]) {
      const secret = await ethers.provider.getStorage(address, base + i);
      assert.notEqual(secret, ethers.ZeroHash);
      await assert.rejects(read(secret, sponsor));
      await assert.rejects(read(secret));
    }
    await play();
    const west = await read((await game.report()).signal);
    await play();
    const h = (await game.report()).signal;
    await assert.rejects(read(h, sponsor));
    const east = await read(h);
    const matches = Array.from({ length: 8 }, (_, i) => i).filter(
      (i) =>
        Math.max(0, 3 - Math.abs(i - 2)) === west &&
        Math.max(0, 3 - Math.abs(i - 5)) === east,
    );
    assert.equal(matches.length, 1);
    await play(matches[0]);
    assert.equal((await game.sessions(owner.address)).key, ethers.ZeroAddress);
    assert.equal(
      await fhevm.userDecryptEbool(
        (await game.report()).carrying,
        address,
        owner,
      ),
      true,
    );
    await assert.rejects(relay.extract(6));
    await assert.rejects(foreign.extract(6));
    await game.extract(6);
    await assert.rejects(game.extract(6));
    const r = await game.report();
    assert.equal(
      await fhevm.userDecryptEuint(
        FhevmType.euint16,
        r.recovered,
        address,
        owner,
      ),
      1n,
    );
    assert.equal(
      await fhevm.userDecryptEuint(
        FhevmType.euint16,
        r.nextLevel,
        address,
        owner,
      ),
      2n,
    );
  });
  it("rejects substitution, foreign proofs, incorrect scope, high fees, stale grants and expired keys", async () => {
    const { game, relay, foreign, owner, sign, seal, key, sponsor } =
      await setup();
    const input = await seal(1),
      args = await sign(input);
    await assert.rejects(foreign.play(...args, fees));
    await assert.rejects(
      relay.play(...args, { ...fees, gasPrice: fees.gasPrice + 1n }),
    );
    await assert.rejects(relay.play(...(await sign(input, key, 1)), fees));
    await assert.rejects(
      relay.play(...(await sign(await seal(2, sponsor))), fees),
    );
    await assert.rejects(
      relay.play(owner.address, 1, ...(await seal(0)), ...args.slice(4), fees),
    );
    await game.revoke();
    await assert.rejects(relay.play(...args, fees));
    await game.resume(1, key.address);
    await assert.rejects(relay.play(...args, fees));
    const renewed = await sign(input);
    await ethers.provider.send("evm_increaseTime", [1801]);
    await ethers.provider.send("evm_mine", []);
    await assert.rejects(relay.play(...renewed, fees));
    const replacement = ethers.Wallet.createRandom();
    await game.resume(1, replacement.address);
    await relay.play(...(await sign(input, replacement)), fees);
    await game.manual(2, ...(await seal(1)));
    assert.equal((await game.sessions(owner.address)).key, ethers.ZeroAddress);
    assert.deepEqual([...(await game.status())], [3n, 1n, 4n]);
  });
});
