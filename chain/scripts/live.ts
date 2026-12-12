import assert from "node:assert/strict";
import { artifacts, ethers, fhevm, network } from "hardhat";
import { createInstance, SepoliaConfig } from "@zama-fhe/relayer-sdk/node";
import type { ContractTransactionResponse, Signer } from "ethers";

// Opt-in, separate from npm test. Use a fresh, funded test player.
async function main() {
  const { CRE_ADDRESS, SEPOLIA_RPC_URL, SEPOLIA_PLAYER_KEY, CRE_APPROVAL } =
    process.env;
  assert.equal(CRE_APPROVAL, "test-sepolia");
  assert.ok(CRE_ADDRESS && SEPOLIA_RPC_URL && SEPOLIA_PLAYER_KEY);
  assert.equal(network.name, "sepolia");
  assert.equal(fhevm.isMock, false);
  const provider = ethers.provider;
  assert.equal((await provider.getNetwork()).chainId, 11155111n);
  const address = ethers.getAddress(CRE_ADDRESS);
  const artifact = await artifacts.readArtifact("ConfidentialRelicEngine");
  assert.equal(await provider.getCode(address), artifact.deployedBytecode);
  const player = new ethers.Wallet(SEPOLIA_PLAYER_KEY, provider);
  const other = ethers.Wallet.createRandom();
  const game = new ethers.Contract(address, artifact.abi, player);
  assert.equal(await game.confidentialProtocolId(), 10001n);
  assert.equal((await game.status()).room, 0n);
  const sdk = await createInstance({
    ...SepoliaConfig,
    network: SEPOLIA_RPC_URL,
  });
  const input = await sdk
    .createEncryptedInput(address, player.address)
    .add8(0)
    .encrypt();
  async function confirm(tx: ContractTransactionResponse) {
    console.log("Submitted test transaction", tx.hash);
    const receipt = await tx.wait(2, 240000);
    assert.equal(receipt?.status, 1);
  }
  await confirm(await game.register());
  await confirm(await game.startRun(0));
  const before = (await game.report()).health;
  await confirm(await game.crossTrap(1, input.handles[0], input.inputProof));
  const handle: `0x${string}` = (await game.report()).health;
  assert.notEqual(handle, before);
  assert.equal((await game.status()).nonce, 2n);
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
main().catch(() => {
  console.error(
    "Live check failed. Reconcile submitted transactions before retrying. No secret diagnostics printed.",
  );
  process.exitCode = 1;
});
