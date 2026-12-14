import assert from "node:assert/strict";
import {
  Wallet,
  Interface,
  keccak256,
  getAddress,
  isHexString,
  ZeroAddress,
  ZeroHash,
  toQuantity,
} from "ethers";
import { reserveWei } from "./ledger.mjs";

const abi = new Interface([
  "function play(address,uint64,bytes32,bytes,uint8,bytes32,bytes32)",
  "function sponsor() view returns(address)",
  "function confidentialProtocolId() view returns(uint256)",
  "function LEVEL_LIMIT() view returns(uint16)",
  "function sessions(address) view returns(address,uint64,uint64)",
  "function status() view returns(uint64,uint8,uint8)",
]);
const fees = {
  gasLimit: 1900000n,
  maxFeePerGas: 100000000n,
  maxPriorityFeePerGas: 1000000n,
};
const runtime =
  "0x2b60bc30b05c6d325c79e2b5d5c4ace1ee4bdd0130070b49b4014a4cab525d5d";
export function parseStep(body, allowed) {
  const { player, nonce, handle, proof, v, r, s } = body;
  assert(
    getAddress(player) === allowed &&
      Number.isInteger(nonce) &&
      nonce >= 1 &&
      nonce <= 5,
  );
  assert(
    isHexString(handle, 32) &&
      isHexString(proof, true) &&
      proof.length <= 16386,
  );
  assert((v === 27 || v === 28) && isHexString(r, 32) && isHexString(s, 32));
  const scan = nonce === 3 || nonce === 4;
  assert((handle === ZeroHash) === scan && (proof === "0x") === scan);
  const data = abi.encodeFunctionData("play", [
    allowed,
    nonce,
    handle,
    proof,
    v,
    r,
    s,
  ]);
  return { data, intent: keccak256(data), slot: nonce };
}

export function sepolia(config, request = fetch) {
  const { engine, sponsor, player, active } = config;
  const wallet = new Wallet(config.signingKey);
  assert(
    wallet.address === sponsor && new URL(config.rpc).protocol === "https:",
  );
  let id = 0;
  async function rpc(method, ...params) {
    const seq = ++id;
    const response = await request(config.rpc, {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: seq, jsonrpc: "2.0", method, params }),
    });
    assert(response.ok);
    const j = await response.json();
    assert(!j.error && j.id === seq && j.result !== undefined);
    return j.result;
  }
  async function call(name, args = []) {
    const data = abi.encodeFunctionData(name, args);
    return abi.decodeFunctionResult(
      name,
      await rpc("eth_call", { to: engine, from: player, data }, "latest"),
    );
  }
  async function verify() {
    const [id, code, ownerCode, block] = await Promise.all([
      rpc("eth_chainId"),
      rpc("eth_getCode", engine, "latest"),
      rpc("eth_getCode", sponsor, "latest"),
      rpc("eth_getBlockByNumber", "latest", false),
    ]);
    assert(
      id === "0xaa36a7" &&
        ownerCode === "0x" &&
        Math.abs(Date.now() / 1000 - Number(block.timestamp)) < 180,
    );
    if (code === "0x") {
      assert(!active);
      return false;
    }
    assert.equal(keccak256(code), runtime);
    const [[addr], [protocol], [limit]] = await Promise.all([
      call("sponsor"),
      call("confidentialProtocolId"),
      call("LEVEL_LIMIT"),
    ]);
    assert(addr === sponsor && protocol === 10001n && limit === 500n);
    return true;
  }
  async function funds(nonce, remaining) {
    const [latest, pending, balance] = await Promise.all([
      rpc("eth_getTransactionCount", sponsor, "latest"),
      rpc("eth_getTransactionCount", sponsor, "pending"),
      rpc("eth_getBalance", sponsor, "pending"),
    ]);
    assert(
      Number(latest) === nonce &&
        pending === latest &&
        BigInt(balance) >= BigInt(remaining) * reserveWei,
    );
  }
  async function validate({ slot, data }, nonce) {
    assert(active);
    const [block, [key, expiry], [seq, run, room]] = await Promise.all([
      rpc("eth_getBlockByNumber", "latest", false),
      call("sessions", [player]),
      call("status"),
      funds(nonce, 6 - slot),
    ]);
    assert(seq === BigInt(slot) && run === 1n && room === BigInt(slot + 1));
    assert(
      key !== ZeroAddress &&
        expiry > BigInt(block.timestamp) + 60n &&
        expiry > BigInt(Math.floor(Date.now() / 1000)) + 60n,
    );
    assert(
      BigInt(block.baseFeePerGas) > 0n &&
        BigInt(block.baseFeePerGas) * 2n + fees.maxPriorityFeePerGas <=
          fees.maxFeePerGas,
    );
    const tx = {
      from: sponsor,
      to: engine,
      data,
      value: "0x0",
      gas: toQuantity(fees.gasLimit),
      maxFeePerGas: toQuantity(fees.maxFeePerGas),
      maxPriorityFeePerGas: toQuantity(fees.maxPriorityFeePerGas),
    };
    // The verified V2 executor checks the scoped signature, nonce and owner-bound proof.
    const [result, gas] = await Promise.all([
      rpc("eth_call", tx, "latest"),
      rpc("eth_estimateGas", tx),
    ]);
    assert(
      result === "0x" &&
        BigInt(gas) > 0n &&
        BigInt(gas) * 12n <= fees.gasLimit * 10n,
    );
  }
  async function receipt(hash) {
    const r = await rpc("eth_getTransactionReceipt", hash);
    if (!r) return null;
    assert(
      r.transactionHash === hash &&
        getAddress(r.from) === sponsor &&
        getAddress(r.to) === engine,
    );
    const block = Number(r.blockNumber);
    if (Number(await rpc("eth_blockNumber")) < block + 1) return null;
    assert.equal(
      (await rpc("eth_getBlockByNumber", r.blockNumber, false)).hash,
      r.blockHash,
    );
    assert(["0x1", "0x0"].includes(r.status) && isHexString(r.blockHash, 32));
    const gas = Number(r.gasUsed),
      price = Number(r.effectiveGasPrice);
    assert(gas >= 21000 && gas <= 1900000 && price >= 0 && price <= 100000000);
    return {
      block,
      blockHash: r.blockHash,
      gas,
      price,
      state: r.status === "0x1" ? "confirmed" : "reverted",
    };
  }
  return {
    verify,
    decode(data) {
      const [owner, nonce, handle, proof, v, r, s] = abi.decodeFunctionData(
        "play",
        data,
      );
      return parseStep(
        {
          player: owner,
          nonce: Number(nonce),
          handle,
          proof,
          v: Number(v),
          r,
          s,
        },
        player,
      );
    },
    funds,
    validate,
    receipt,
    sign: ({ data }, nonce) => {
      assert(active);
      return wallet.signTransaction({
        data,
        nonce,
        to: engine,
        value: 0n,
        type: 2,
        chainId: 11155111,
        ...fees,
      });
    },
    broadcast: (raw) => {
      assert(active);
      return rpc("eth_sendRawTransaction", raw);
    },
  };
}
