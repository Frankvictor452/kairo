// Standalone, single-writer Sepolia pilot. Never imported by the browser.
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { open, readFile, readdir } from "node:fs/promises";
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
export async function reserve(
  directory: string,
  id: string,
  hash: string,
  receipt = false,
) {
  assert.match(id, /^0x[0-9a-f]{40}-[0-9]{1,2}$/);
  const file = await open(
    join(directory, receipt ? id + ".receipt" : id),
    "wx",
    0o600,
  );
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

export function pilotSlot(allowed: string, player: string, nonce: number) {
  assert(
    getAddress(player) === allowed &&
      Number.isInteger(nonce) &&
      nonce >= 1 &&
      nonce <= 5,
  );
  return allowed.toLowerCase() + "-" + nonce;
}

export function throttle() {
  let since = 0,
    count = 0;
  return (time: number) => {
    if (time - since >= 60000) {
      since = time;
      count = 0;
    }
    return ++count <= 20;
  };
}

export function relayServer(
  origin: string,
  engine: string,
  sponsor: string,
  volumeId: string,
  submit?: (body: string) => Promise<string>,
) {
  const allow = throttle();
  let busy = false;
  return createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (req.method === "GET" && req.url === "/health") {
      res.writeHead(200, { "Content-Type": "application/json" }).end(
        JSON.stringify({
          mode: submit ? "active" : "preflight",
          origin,
          engine,
          sponsor,
          volumeId,
        }),
      );
      return;
    }
    if (req.headers.origin !== origin || req.url !== "/session") {
      res.writeHead(403).end();
      return;
    }
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    if (req.method === "OPTIONS") {
      res.setHeader("Access-Control-Allow-Methods", "POST");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type");
      res.writeHead(204).end();
      return;
    }
    if (!submit) {
      res.writeHead(503).end();
      return;
    }
    if (!allow(Date.now())) {
      res.writeHead(429).end();
      return;
    }
    if (
      busy ||
      req.method !== "POST" ||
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
  });
}

async function start() {
  const env = process.env;
  const preflight = env.SESSION_RELAY_ENABLED === "preflight";
  assert(preflight || env.SESSION_RELAY_ENABLED === "approved-sepolia");
  const address = getAddress(env.SESSION_ENGINE!);
  const directory = env.SESSION_LEDGER!;
  assert(directory.startsWith("/"));
  const playerAddress = getAddress(env.SESSION_PLAYER!);
  const origin = env.SESSION_ORIGIN!;
  assert(new URL(origin).origin === origin && origin.startsWith("https://"));
  assert(env.SEPOLIA_RPC_URL?.startsWith("https://"));
  assert(new URL(origin).hostname.includes("."));
  const railway = !!env.RAILWAY_SERVICE_ID;
  if (railway) {
    assert.equal(env.RAILWAY_VOLUME_MOUNT_PATH, directory);
    const mounts = await readFile("/proc/self/mountinfo", "utf8");
    assert(mounts.split("\n").some((line) => line.split(" ")[4] === directory));
  }
  const rpc = new JsonRpcProvider(env.SEPOLIA_RPC_URL!, undefined, {
    cacheTimeout: -1,
    batchMaxCount: 1,
  });
  const signer = new Wallet(env.SESSION_SPONSOR_KEY!, rpc);
  assert(signer.address !== playerAddress);
  const ledgerIdentity = address + "@" + signer.address + "@" + playerAddress;
  if (
    railway &&
    preflight &&
    (await readdir(directory)).every((f) => f === "lost+found")
  ) {
    const file = await open(join(directory, "identity"), "wx", 0o600);
    try {
      await file.writeFile(ledgerIdentity);
      await file.sync();
    } finally {
      await file.close();
    }
    const marker = await open(join(directory, "pilot-id"), "wx", 0o600);
    try {
      await marker.writeFile(randomUUID());
      await marker.sync();
    } finally {
      await marker.close();
    }
    const dir = await open(directory, "r");
    try {
      await dir.sync();
    } finally {
      await dir.close();
    }
  }
  assert.equal(
    (await readFile(join(directory, "identity"), "utf8")).trim().toLowerCase(),
    ledgerIdentity.toLowerCase(),
  );
  const volumeId = railway
    ? await readFile(join(directory, "pilot-id"), "utf8")
    : "local";
  if (railway) assert(/^[0-9a-f-]{36}$/.test(volumeId));
  const serve = (submit?: (body: string) => Promise<string>) => {
    const server = relayServer(
      origin,
      address,
      signer.address,
      volumeId,
      submit,
    );
    if (railway) server.listen(Number(env.PORT), "0.0.0.0");
    else server.listen(8787, "127.0.0.1");
  };
  if (preflight) {
    assert.equal(signer.address, getAddress(env.SESSION_SPONSOR_ADDRESS!));
    assert.equal(await rpc.send("eth_chainId", []), "0xaa36a7");
    assert.equal(await rpc.getCode(signer.address), "0x");
    assert(
      (await rpc.getBalance(signer.address)) >=
        5n * limits.gasLimit * limits.maxFeePerGas,
    );
    assert.equal(await rpc.getCode(address), "0x");
    assert.equal(
      await signer.getNonce("latest"),
      await signer.getNonce("pending"),
    );
    serve();
    return;
  }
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
  // Recover confirmed receipts after restart without ever sending again.
  async function reconcile() {
    const files = await readdir(directory);
    for (const id of files.filter((file) =>
      /^0x[a-f0-9]{40}-[1-5]$/.test(file),
    )) {
      if (files.includes(id + ".receipt")) continue;
      const hash = await readFile(join(directory, id), "utf8");
      assert(isHexString(hash, 32));
      const r = await rpc.getTransactionReceipt(hash);
      if (!r || (await r.confirmations()) < 2) continue;
      assert(
        r.from === signer.address &&
          r.to === address &&
          r.fee <= limits.gasLimit * limits.maxFeePerGas,
      );
      assert.equal((await rpc.getBlock(r.blockNumber))?.hash, r.blockHash);
      await reserve(
        directory,
        id,
        JSON.stringify({
          hash,
          block: r.blockNumber,
          blockHash: r.blockHash,
          status: r.status,
          gas: r.gasUsed.toString(),
          wei: r.fee.toString(),
        }),
        true,
      );
    }
  }
  await reconcile();
  setInterval(
    () => void reconcile().catch(() => console.error("Check sponsor ledger")),
    30000,
  );
  async function submit(body: string) {
    const { player, nonce, handle, proof, v, r, s } = JSON.parse(body);
    const slot = pilotSlot(playerAddress, player, nonce);
    assert(!(await readdir(directory)).includes(slot));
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
        Math.abs(block.timestamp - Date.now() / 1000) < 180 &&
        block.baseFeePerGas * 2n + limits.maxPriorityFeePerGas <=
          limits.maxFeePerGas,
    );
    const grant = await game.sessions(player);
    assert(grant.expires > BigInt(block.timestamp + 60));
    // Full simulation authenticates the scoped signature and encrypted proof
    // against current contract state before reservation or sponsor signing.
    await game.play.staticCall(...args, limits);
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
    await reserve(directory, slot, hash);
    await rpc.broadcastTransaction(raw);
    return hash;
  }
  serve(submit);
}
if (require.main === module)
  void start().catch(() => {
    console.error("Session relay configuration or verification failed");
    process.exitCode = 1;
  });
