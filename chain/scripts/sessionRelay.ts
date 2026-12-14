// Standalone, single-writer Sepolia pilot. Never imported by the browser.
import { createServer } from "node:http";
import { open, readFile } from "node:fs/promises";
import { join } from "node:path";
import assert from "node:assert/strict";
import {
  Contract,
  JsonRpcProvider,
  Wallet,
  getAddress,
  isHexString,
  keccak256,
} from "ethers";

export const limits = {
  gasLimit: 1900000n,
  maxFeePerGas: 100000000n,
  maxPriorityFeePerGas: 1000000n,
};
export async function reserve(directory: string, id: string, hash: string) {
  assert.match(id, /^0x[0-9a-f]{40}-[0-9]{1,2}$/);
  const file = await open(join(directory, id), "wx", 0o600);
  try {
    await file.writeFile(hash);
    await file.sync();
  } finally {
    await file.close();
  }
  const dir = await open(directory, "r");
  try {
    await dir.sync();
  } finally {
    await dir.close();
  }
}

async function start() {
  const env = process.env;
  assert.equal(env.SESSION_RELAY_ENABLED, "approved-sepolia");
  const address = getAddress(env.SESSION_ENGINE!);
  const directory = env.SESSION_LEDGER!;
  assert(directory.startsWith("/"));
  const players = new Set(
    env.SESSION_PLAYERS!.split(",").map((a) => getAddress(a.trim())),
  );
  const rpc = new JsonRpcProvider(env.SEPOLIA_RPC_URL!);
  const signer = new Wallet(env.SESSION_SPONSOR_KEY!, rpc);
  const artifact = JSON.parse(
    await readFile(
      join(
        __dirname,
        "../artifacts/contracts/SessionRelicEngine.sol/SessionRelicEngine.json",
      ),
      "utf8",
    ),
  );
  const game = new Contract(address, artifact.abi, signer);
  const verify = async () => {
    assert.equal(await rpc.send("eth_chainId", []), "0xaa36a7");
    assert.equal(
      keccak256(await rpc.getCode(address)),
      keccak256(artifact.deployedBytecode),
    );
    assert.equal(await game.sponsor(), signer.address);
    assert.equal(await game.confidentialProtocolId(), 10001n);
  };
  await verify();
  async function submit(body: string) {
    const { player, nonce, handle, proof, v, r, s } = JSON.parse(body);
    assert(players.has(getAddress(player)));
    assert(
      Number.isInteger(nonce) &&
        nonce >= 1 &&
        nonce <= 19 &&
        [1, 2, 3, 4, 5].includes(nonce % 7),
    );
    assert(
      isHexString(handle, 32) &&
        isHexString(proof, true) &&
        proof.length <= 16386,
    );
    assert((v === 27 || v === 28) && isHexString(r, 32) && isHexString(s, 32));
    await verify();
    const args = [player, nonce, handle, proof, v, r, s];
    const block = await rpc.getBlock("latest");
    assert(
      block?.baseFeePerGas &&
        block.baseFeePerGas * 2n + limits.maxPriorityFeePerGas <=
          limits.maxFeePerGas,
    );
    const grant = await game.sessions(player);
    assert(grant.expires > BigInt(block.timestamp + 60));
    const gas = await game.play.estimateGas(...args, limits);
    assert(gas * 12n <= limits.gasLimit * 10n);
    assert(
      (await rpc.getBalance(signer.address)) >=
        limits.gasLimit * limits.maxFeePerGas,
    );
    const data = game.interface.encodeFunctionData("play", args);
    const raw = await signer.signTransaction({
      chainId: 11155111,
      type: 2,
      to: address,
      value: 0n,
      data,
      ...limits,
      nonce: await signer.getNonce("pending"),
    });
    const hash = keccak256(raw);
    // Burn the slot even on ambiguous submission. Never replace or retry a signed send.
    await reserve(
      directory,
      getAddress(player).toLowerCase() + "-" + nonce,
      hash,
    );
    await rpc.broadcastTransaction(raw);
    return hash;
  }
  let busy = false;
  createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (
      busy ||
      req.method !== "POST" ||
      req.url !== "/session" ||
      req.headers.origin !== "https://playkairo.vercel.app" ||
      req.headers["content-type"] !== "application/json"
    ) {
      res.writeHead(403).end();
      return;
    }
    busy = true;
    try {
      let body = "";
      req.setTimeout(5000, () => req.destroy());
      for await (const chunk of req) {
        body += chunk;
        assert(body.length <= 20000);
      }
      req.setTimeout(0);
      const hash = await submit(body);
      res
        .writeHead(200, { "Content-Type": "application/json" })
        .end(JSON.stringify({ hash }));
    } catch {
      res.writeHead(409).end();
    } finally {
      busy = false;
    }
  }).listen(8787, "127.0.0.1");
}
if (require.main === module)
  void start().catch(() => {
    console.error("Session relay configuration or verification failed");
    process.exitCode = 1;
  });
