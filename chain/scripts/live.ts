import assert from "node:assert/strict";
import { randomInt } from "node:crypto";
import { artifacts, ethers, network } from "hardhat";
import { createInstance, SepoliaConfig } from "@zama-fhe/relayer-sdk/node";
import type { Signer } from "ethers";
import record from "../../apps/web/src/chain/sepolia.json";
import abi from "../../apps/web/src/chain/ConfidentialRelicEngine.abi.json";
import { playerBudget, steps } from "./playerBudget";

let stage = "configuration";
async function main() {
  const { SEPOLIA_RPC_URL, SEPOLIA_PLAYER_KEY, CRE_APPROVAL } = process.env;
  assert.ok(CRE_APPROVAL === "test-sepolia" || CRE_APPROVAL === "preflight");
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
  const other = ethers.Wallet.createRandom();
  const deployment = await provider.getTransactionReceipt(
    record.transactionHash,
  );
  assert.equal(deployment?.contractAddress, address);
  assert.notEqual(deployment?.from, player.address);
  const game = new ethers.Contract(address, abi, player);
  assert.equal(await game.confidentialProtocolId(), 10001n);
  console.log("PASS runtime, ABI, Sepolia, protocol and distinct player");
  stage = "fresh player and pending nonce";
  const state = await game.status();
  assert.equal(state.room, 0n);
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
  stage = "relayer encrypted input proof";
  const input = await sdk
    .createEncryptedInput(address, player.address)
    .add8(randomInt(4))
    .encrypt();
  assert.ok(input.inputProof.length && input.handles.length === 1);
  console.log("PASS SDK initialization and encrypted input proof");
  const reserve = playerBudget(balance);
  const args = [[], [0], [1, input.handles[0], input.inputProof]];
  let total = 0n;
  const executor = "0x92C920834Ec8941d2C77D188936E1f7A6f49c127";
  const caller = ethers.zeroPadValue(address, 32).toLowerCase();
  const sub = ethers.id("FheSub(address,bytes32,bytes32,bytes1,bytes32)");
  let result = "";
  for (const [i, action] of steps.entries()) {
    stage = action + " quote";
    const data = game.interface.encodeFunctionData(action, args[i]);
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
    const tx = await provider.broadcastTransaction(raw);
    stage = action + " confirmation";
    const receipt = await tx.wait(2, 240000);
    assert.ok(receipt);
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
    const logs = receipt.logs.filter(
      (l) =>
        l.address.toLowerCase() === executor.toLowerCase() &&
        l.topics[1] === caller,
    );
    assert.ok(logs.length);
    if (action === "crossTrap") {
      const operation = logs.find((l) => l.topics[0] === sub);
      assert.ok(operation);
      result = "0x" + operation.data.slice(-64);
    }
  }
  const handle: `0x${string}` = (await game.report()).health;
  assert.equal(handle, result);
  assert.equal((await game.status()).nonce, 2n);
  console.log("PASS executor subtraction result matches health");
  stage = "ACL grants";
  const acl = new ethers.Contract(
    SepoliaConfig.aclContractAddress,
    [
      "function persistAllowed(bytes32,address) view returns(bool)",
      "function isAllowedForDecryption(bytes32) view returns(bool)",
    ],
    provider,
  );
  assert.equal(await acl.persistAllowed(handle, address), true);
  assert.equal(await acl.persistAllowed(handle, player.address), true);
  assert.equal(await acl.persistAllowed(handle, other.address), false);
  assert.equal(await acl.isAllowedForDecryption(handle), false);
  // Layout is the first mapping, each encrypted field occupies one slot.
  const base = BigInt(
    ethers.solidityPackedKeccak256(
      ["uint256", "uint256"],
      [BigInt(player.address), 0],
    ),
  );
  for (const offset of [0n, 1n, 2n]) {
    const hidden = await provider.getStorage(address, base + offset);
    assert.notEqual(hidden, ethers.ZeroHash);
    assert.equal(await acl.persistAllowed(hidden, address), true);
    assert.equal(await acl.persistAllowed(hidden, player.address), false);
    assert.equal(await acl.persistAllowed(hidden, other.address), false);
    assert.equal(await acl.isAllowedForDecryption(hidden), false);
  }
  console.log("PASS private layout and health ACLs");
  stage = "owner user decryption";
  async function decrypt(user: Signer) {
    const keys = sdk.generateKeypair();
    const start = Math.floor(Date.now() / 1000) - 60;
    const typed = sdk.createEIP712(keys.publicKey, [address], start, 1);
    const signature = await user.signTypedData(
      typed.domain,
      {
        UserDecryptRequestVerification: [
          ...typed.types.UserDecryptRequestVerification,
        ],
      },
      typed.message,
    );
    const values = await sdk.userDecrypt(
      [{ handle, contractAddress: address }],
      keys.privateKey,
      keys.publicKey,
      signature,
      [address],
      await user.getAddress(),
      start,
      1,
    );
    return values[handle];
  }
  const hp = await decrypt(player);
  assert.ok(hp === 2n || hp === 3n);
  console.log("PASS authorized health decryption");
  stage = "unrelated signer denial";
  // Never count RPC failures, timeouts or bad signatures as access denial.
  await assert.rejects(
    decrypt(other),
    (err: unknown) =>
      err instanceof Error &&
      err.message.toLowerCase().includes(other.address.toLowerCase()) &&
      err.message.includes("is not authorized to user decrypt handle"),
  );
  console.log(
    "Live encrypted crossing, owner decryption and SDK ACL denial passed.",
  );
}
main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "";
  const reason = message.match(
    /\b(?:4\d\d|5\d\d|ETIMEDOUT|ENOTFOUND|ECONNRESET|ECONNREFUSED|CALL_EXCEPTION|INSUFFICIENT_FUNDS|NETWORK_ERROR|TIMEOUT|INVALID_ARGUMENT)\b/,
  )?.[0];
  console.error("Validation stopped at", stage, reason ?? "check failed");
  process.exitCode = 1;
});
