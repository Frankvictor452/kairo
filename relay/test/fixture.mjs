import { Wallet, keccak256, toUtf8Bytes } from "ethers";
import { randomBytes } from "node:crypto";
import { digest } from "../lib/ledger.mjs";

export function fixture(gasLimit = 1900000n) {
  const wallet = Wallet.createRandom();
  const config = {
    sponsor: wallet.address,
    engine: Wallet.createRandom().address,
    base: 3,
    identity: digest(randomBytes(32)),
    key: randomBytes(32),
  };
  const sent = [];
  const rows = [];
  let receipt = null;
  const step = (slot, value = "test") => {
    const data = keccak256(toUtf8Bytes(value + slot));
    return { slot, data, intent: keccak256(data) };
  };
  const chain = {
    async validate() {},
    sign: ({ data }, nonce) =>
      wallet.signTransaction({
        data,
        to: config.engine,
        nonce,
        chainId: 11155111,
        type: 2,
        gasLimit,
        maxFeePerGas: 100000000n,
        maxPriorityFeePerGas: 1000000n,
      }),
    async broadcast(raw) {
      const hash = keccak256(raw);
      sent.push(hash);
      return hash;
    },
    async receipt() {
      return receipt;
    },
  };
  function mine(state = "confirmed") {
    receipt = {
      state,
      block: 10,
      blockHash: keccak256(toUtf8Bytes("block")),
      gas: 300000,
      price: 50,
    };
  }
  async function db(op, p = {}) {
    const row = rows.find((r) => r.hash === p.hash);
    if (op === "read") return structuredClone(rows);
    if (op === "reserve") {
      if (p.slot !== rows.length + 1) return false;
      rows.push({ ...p, state: "prepared", sponsor_nonce: p.nonce });
      return true;
    }
    if (op === "claim" && row.state === "prepared") {
      row.state = "sending";
      return true;
    }
    if (op === "settle" && row.state === "sending") {
      Object.assign(row, {
        state: p.state,
        fee: p.price * p.gas,
        block_hash: p.blockHash,
      });
      return true;
    }
    return false;
  }
  return { config, db, chain, sent, rows, step, mine };
}
