import assert from "node:assert/strict";
import { randomInt } from "node:crypto";
import { artifacts, ethers, network } from "hardhat";
import { createInstance, SepoliaConfig } from "@zama-fhe/relayer-sdk/node";
import { inferShrine, route } from "./clues";
import record from "../../apps/web/src/chain/sepolia.json";
import abi from "../../apps/web/src/chain/ConfidentialRelicEngine.abi.json";
import { playerBudget } from "./playerBudget";

let stage = "configuration";
async function main() {
  const { SEPOLIA_RPC_URL, SEPOLIA_PLAYER_KEY, CRE_APPROVAL } = process.env;
  assert.ok(CRE_APPROVAL === "recover-sepolia" || CRE_APPROVAL === "preflight");
  assert.ok(SEPOLIA_RPC_URL && SEPOLIA_PLAYER_KEY);
  assert.equal(new URL(SEPOLIA_RPC_URL).protocol, "https:");
  assert.equal(network.name, "sepolia");
  // Direct JSON-RPC and the official SDK, no mock plugin decryption.
  const provider = new ethers.JsonRpcProvider(SEPOLIA_RPC_URL, undefined, {
    batchMaxCount: 1,
  });
  assert.equal((await provider.getNetwork()).chainId, 11155111n);
  assert.equal(SepoliaConfig.chainId, 11155111);
  const address = "0xa11A479F973DDd1CadDfEdE90DD3333Ba00995AE";
  assert.equal(record.address, address);
  stage = "runtime and ABI";
  const artifact = await artifacts.readArtifact("ConfidentialRelicEngine");
  assert.deepEqual(artifact.abi, abi);
  const code = await provider.getCode(address);
  assert.equal(code, artifact.deployedBytecode);
  assert.equal(ethers.keccak256(code), record.runtimeHash);
  stage = "player key";
  const player = new ethers.Wallet(SEPOLIA_PLAYER_KEY, provider);

  const deployment = await provider.getTransactionReceipt(
    record.transactionHash,
  );
  assert.equal(deployment?.contractAddress, address);
  assert.notEqual(deployment?.from, player.address);
  const game = new ethers.Contract(address, abi, player);
  assert.equal(await game.confidentialProtocolId(), 10001n);
  console.log("PASS runtime, ABI, Sepolia, protocol and distinct player");

  stage = "Phase 2B player and run";
  const crossing = await provider.getTransactionReceipt(
    "0x33724abcd1dddb055ebf5b87063b26a51b4e7808e36c3f92586c44e2cc1edb60",
  );
  assert.equal(crossing?.status, 1);
  assert.equal(crossing?.from, player.address);
  assert.equal(crossing?.to, address);
  async function checkState(n: number, room: number) {
    const state = await game.status();
    assert.equal(state.nonce, BigInt(n));
    assert.equal(state.runs, 1n);
    assert.equal(state.room, BigInt(room));
  }
  await checkState(2, 3);
  console.log("PASS original player, run 1, Guardian, nonce 2");
  const nonce = await provider.getTransactionCount(player.address);
  assert.equal(
    await provider.getTransactionCount(player.address, "pending"),
    nonce,
  );
  const balance = await provider.getBalance(player.address, "pending");
  console.log("Player balance wei", balance.toString());
  stage = "player funding";
  assert.ok(balance > 0n);
  stage = "SDK initialization";
  const sdk = await createInstance({
    ...SepoliaConfig,
    network: SEPOLIA_RPC_URL,
  });
  const acl = new ethers.Contract(
    SepoliaConfig.aclContractAddress,
    [
      "function persistAllowed(bytes32,address) view returns(bool)",
      "function isAllowedForDecryption(bytes32) view returns(bool)",
    ],
    provider,
  );

  const keys = sdk.generateKeypair();
  const start = Math.floor(Date.now() / 1000) - 60;
  const typed = sdk.createEIP712(keys.publicKey, [address], start, 1);
  const signature = await player.signTypedData(
    typed.domain,
    {
      UserDecryptRequestVerification: [
        ...typed.types.UserDecryptRequestVerification,
      ],
    },
    typed.message,
  );
  type Field =
    "health" | "signal" | "carrying" | "experience" | "recovered" | "nextLevel";
  async function read(label: string, fields: Field[]) {
    stage = label + " authorized output";
    const report = await game.report();
    const handles = fields.map((f): `0x${string}` => report[f]);
    for (const h of handles) {
      assert.notEqual(h, ethers.ZeroHash);
      assert.equal(await acl.persistAllowed(h, player.address), true);
      assert.equal(await acl.isAllowedForDecryption(h), false);
    }
    const t = Date.now();
    const values = await sdk.userDecrypt(
      handles.map((handle) => ({ handle, contractAddress: address })),
      keys.privateKey,
      keys.publicKey,
      signature,
      [address],
      player.address,
      start,
      1,
    );
    console.log(label, "decrypt ms", Date.now() - t);
    return handles.map((h) => values[h]);
  }
  const profile: Field[] = [
    "health",
    "carrying",
    "recovered",
    "nextLevel",
    "experience",
  ];
  const [hp, cargo, count, level, xp] = await read("initial", profile);
  assert.ok(hp === 2n || hp === 3n);
  assert.deepEqual([cargo, count, level, xp], [false, 0n, 1n, 0n]);
  console.log("PASS initial inventory and progression");
  async function encrypt(choice: number) {
    stage = "input encryption";
    const t = Date.now();
    const input = await sdk
      .createEncryptedInput(address, player.address)
      .add8(choice)
      .encrypt();
    assert.ok(input.inputProof.length && input.handles.length === 1);
    console.log("Input ms", Date.now() - t);
    return [input.handles[0], input.inputProof];
  }
  const reserve = playerBudget(balance, route);
  let west: bigint | undefined, east: bigint | undefined;
  let health: bigint = hp;
  let total = 0n;
  const executor = "0x92C920834Ec8941d2C77D188936E1f7A6f49c127";
  for (const [i, action] of route.entries()) {
    const n = 2 + i;
    await checkState(n, 3 + i);
    let data: string;
    switch (action) {
      case "guardian":
        data = game.interface.encodeFunctionData("faceGuardian", [
          n,
          ...(await encrypt(randomInt(4))),
        ]);
        break;
      case "west":
      case "east":
        data = game.interface.encodeFunctionData("moveAndScan", [
          n,
          action === "west" ? 5 : 6,
        ]);
        break;
      case "collect":
        assert.ok(west !== undefined && east !== undefined);
        data = game.interface.encodeFunctionData("collect", [
          n,
          ...(await encrypt(inferShrine(west, east))),
        ]);
        break;
      case "extract":
        data = game.interface.encodeFunctionData("extract", [n]);
        break;
    }
    stage = action + " quote";
    const estimate = await provider.estimateGas({
      to: address,
      from: player.address,
      data,
    });
    const fees = await provider.getFeeData();
    assert.ok(fees.maxFeePerGas && fees.maxPriorityFeePerGas !== null);
    const limits = reserve(
      action,
      estimate,
      fees.maxFeePerGas,
      fees.maxPriorityFeePerGas,
    );
    console.log(
      action,
      "reserved wei",
      (limits.gasLimit * limits.maxFeePerGas).toString(),
    );
    if (CRE_APPROVAL === "preflight") return;
    stage = action + " nonce";
    assert.equal(
      await provider.getTransactionCount(player.address, "pending"),
      nonce + i,
    );
    const raw = await player.signTransaction({
      ...limits,
      to: address,
      data,
      nonce: nonce + i,
    });
    stage = action + " broadcast";
    console.log(action, "signed hash", ethers.keccak256(raw));
    const t = Date.now();
    const tx = await provider.broadcastTransaction(raw);
    stage = action + " confirmation";
    const receipt = await tx.wait(2, 240000);
    assert.ok(receipt);
    console.log(
      action,
      "confirm ms",
      Date.now() - t,
      "block",
      receipt.blockNumber,
    );
    total += receipt.fee;
    console.log(
      action,
      "receipt",
      receipt.hash,
      "gas",
      receipt.gasUsed.toString(),
      "fee wei",
      receipt.fee.toString(),
      "status",
      receipt.status,
    );
    console.log(
      "Total wei",
      total.toString(),
      "remaining wei",
      (
        await provider.getBalance(player.address, receipt.blockNumber)
      ).toString(),
    );
    assert.equal(receipt.status, 1);
    stage = action + " executor logs";

    assert.ok(
      receipt.logs.some(
        (l) =>
          l.address.toLowerCase() === executor.toLowerCase() &&
          l.topics[1] === ethers.zeroPadValue(address, 32).toLowerCase(),
      ),
    );
    await checkState(n + 1, action === "extract" ? 1 : 4 + i);
    if (action === "guardian") {
      const [after] = await read(action, ["health"]);
      assert.ok(
        typeof after === "bigint" && (after === hp || after === hp - 1n),
      );
      health = after;
      console.log("PASS legal guardian outcome");
    } else if (action === "west" || action === "east") {
      const [signal] = await read(action, ["signal"]);
      assert.ok(typeof signal === "bigint" && signal >= 0n && signal <= 3n);
      if (action === "west") west = signal;
      else {
        east = signal;
        assert.ok(west !== undefined);
        inferShrine(west, east);
        console.log("PASS unique authorized solution");
      }
    } else if (action === "collect") {
      const [carrying, recovered] = await read(action, [
        "carrying",
        "recovered",
      ]);
      assert.equal(recovered, 0n);
      if (carrying !== true) throw new Error("No cargo");
      console.log("PASS provisional cargo only");
    } else {
      const final = await read(action, profile);
      assert.deepEqual(final, [health, false, 1n, 2n, health + 97n]);
      console.log("PASS cargo cleared, recovered 1, level 2, XP verified");
      stage = "read-only replay check";
      await assert.rejects(
        game.extract.staticCall(6),
        (err: unknown) =>
          ethers.isError(err, "CALL_EXCEPTION") &&
          err.data === ethers.id("WrongStep()").slice(0, 10),
      );
      console.log("PASS duplicate extraction rejected by eth_call");
    }
  }
}
main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "";
  const reason = message.match(
    /\b(?:4\d\d|5\d\d|ETIMEDOUT|ENOTFOUND|ECONNRESET|ECONNREFUSED|CALL_EXCEPTION|INSUFFICIENT_FUNDS|NETWORK_ERROR|TIMEOUT|INVALID_ARGUMENT)\b/,
  )?.[0];
  console.error("Validation stopped at", stage, reason ?? "check failed");
  process.exitCode = 1;
});
