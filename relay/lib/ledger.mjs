import {
  randomBytes,
  createCipheriv,
  createDecipheriv,
  createHash,
} from "node:crypto";
import assert from "node:assert/strict";
import { keccak256, Transaction } from "ethers";

export const reserveWei = 190000000000000n;
export const digest = (value) =>
  createHash("sha256").update(value).digest("hex");
export function database(config, request = fetch) {
  const { url, secret, base, identity } = config;
  assert(
    /^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url) &&
      secret?.startsWith("sb_secret_"),
  );
  return async (op, payload = {}) => {
    const response = await request(url + "/rest/v1/rpc/kairo_ledger", {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
      headers: { apikey: secret, "Content-Type": "application/json" },
      body: JSON.stringify({
        op,
        identity_key: identity,
        initial_nonce: base,
        payload,
      }),
    });
    assert(response.ok);
    return response.json();
  };
}

function seal(raw, key, aad) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(aad));
  return Buffer.concat([
    iv,
    cipher.update(Buffer.from(raw.slice(2), "hex")),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString("base64");
}
function open(row, key, identity) {
  const buf = Buffer.from(row.envelope, "base64");
  const d = createDecipheriv("aes-256-gcm", key, buf.subarray(0, 12));
  d.setAAD(
    Buffer.from(
      [identity, row.slot, row.sponsor_nonce, row.intent, row.hash].join(":"),
    ),
  );
  d.setAuthTag(buf.subarray(-16));
  const raw =
    "0x" +
    Buffer.concat([d.update(buf.subarray(12, -16)), d.final()]).toString("hex");
  assert.equal(keccak256(raw), row.hash);
  return raw;
}

export function ledger(config, db, chain) {
  const { key, identity, base, engine, sponsor } = config;
  async function read() {
    const rows = await db("read");
    assert(Array.isArray(rows) && rows.length <= 5);
    for (const [index, row] of rows.entries()) {
      assert(
        row.slot === index + 1 &&
          row.sponsor_nonce === base + index &&
          BigInt(row.reserved) === reserveWei,
      );
      assert(
        ["prepared", "sending", "confirmed", "reverted"].includes(row.state),
      );
      if (index < rows.length - 1) assert.equal(row.state, "confirmed");
    }
    return rows;
  }
  async function reconcile() {
    const rows = await read();
    for (const row of rows) {
      if (row.state === "prepared") continue;
      const receipt = await chain.receipt(row.hash);
      if (row.state !== "sending") {
        assert(
          receipt &&
            receipt.blockHash === row.block_hash &&
            receipt.state === row.state &&
            BigInt(row.fee) === BigInt(receipt.gas) * BigInt(receipt.price),
        );
      } else if (receipt) {
        assert((await db("settle", { hash: row.hash, ...receipt })) === true);
        row.state = receipt.state;
      }
    }
    return rows;
  }
  async function submit(step) {
    const { slot, intent } = step;
    assert(Number.isInteger(slot) && slot >= 1 && slot <= 5);
    const rows = await reconcile();
    let row = rows[slot - 1];
    if (row) {
      assert.equal(row.intent, intent);
      assert(row.state !== "reverted");
      if (row.state !== "prepared") return row.hash;
    } else {
      assert(
        rows.length === slot - 1 && rows.every((r) => r.state === "confirmed"),
      );
    }
    const nonce = base + slot - 1;
    // RPC validation is repeated on recovery. No fee or calldata changes.
    await chain.validate(step, nonce);
    if (!row) {
      const raw = await chain.sign(step, nonce);
      const hash = keccak256(raw);
      const envelope = seal(
        raw,
        key,
        [identity, slot, nonce, intent, hash].join(":"),
      );
      assert(
        (await db("reserve", {
          slot,
          nonce,
          intent,
          hash,
          envelope,
          reserved: String(reserveWei),
        })) === true,
      );
      row = (await read())[slot - 1];
      assert(row.hash === hash && row.intent === intent);
    }
    const raw = open(row, key, identity);
    const tx = Transaction.from(raw);
    assert(
      tx.from === sponsor &&
        tx.to === engine &&
        tx.chainId === 11155111n &&
        tx.type === 2 &&
        tx.value === 0n &&
        tx.nonce === nonce,
    );
    assert(
      tx.data === step.data &&
        keccak256(tx.data) === intent &&
        tx.gasLimit === 1900000n &&
        tx.maxFeePerGas === 100000000n &&
        tx.maxPriorityFeePerGas === 1000000n,
    );
    // A lost claim response consumes this slot. No send on failed DB acknowledgement.
    assert((await db("claim", { hash: row.hash })) === true);
    assert.equal(await chain.broadcast(raw), row.hash);
    return row.hash;
  }
  // Restore only an unsent envelope. A claimed hash is never eligible again.
  async function recover(hash) {
    const row = (await read()).find((r) => r.hash === hash);
    assert(row?.state === "prepared");
    const tx = Transaction.from(open(row, key, identity));
    const step = chain.decode(tx.data);
    assert(step.slot === row.slot && step.intent === row.intent);
    return submit(step);
  }
  return { submit, recover, reconcile, read };
}
