import test from "node:test";
import assert from "node:assert/strict";
import { ledger, database } from "../lib/ledger.mjs";
import { sepolia, parseStep } from "../lib/chain.mjs";
import { configuration, handler } from "../lib/handler.mjs";
import { Wallet, ZeroHash } from "ethers";
import { fixture } from "./fixture.mjs";

test("duplicate fanout has one winner and byte-identical retries return its hash", async () => {
  const f = fixture(),
    l = ledger(f.config, f.db, f.chain);
  await Promise.allSettled(
    Array.from({ length: 15 }, () => l.submit(f.step(1))),
  );
  assert.equal(f.sent.length, 1);
  assert.equal(await l.submit(f.step(1)), f.sent[0]);
  await assert.rejects(l.submit(f.step(1, "replacement")));
  await assert.rejects(l.submit(f.step(2)));
  assert.equal(f.sent.length, 1);
});
test("database loss before any durable acknowledgement never sends", async () => {
  for (const fault of ["read", "reserve", "claim"]) {
    const f = fixture();
    const l = ledger(
      f.config,
      async (op, p) => {
        const result = await f.db(op, p);
        if (op === fault) throw Error("lost response");
        return result;
      },
      f.chain,
    );
    await assert.rejects(l.submit(f.step(1)));
    assert.equal(f.sent.length, 0);
    if (fault === "claim") {
      await ledger(f.config, f.db, f.chain).submit(f.step(1));
      assert.equal(f.sent.length, 0);
    }
  }
});
test("restart from encrypted prepared bytes revalidates without re-signing", async () => {
  const f = fixture();
  const first = ledger(
    f.config,
    async (op, p) => {
      if (op === "claim") throw Error();
      return f.db(op, p);
    },
    f.chain,
  );
  await assert.rejects(first.submit(f.step(1)));
  const record = f.rows[0];
  assert.equal(record.state, "prepared");
  assert(!record.envelope.includes(f.step(1).data));
  f.chain.sign = () => assert.fail();
  await assert.rejects(
    ledger({ ...f.config, key: Buffer.alloc(32) }, f.db, f.chain).submit(
      f.step(1),
    ),
  );
  assert.equal(
    await ledger(f.config, f.db, f.chain).submit(f.step(1)),
    record.hash,
  );
  assert.equal(f.sent.length, 1);
});
test("interrupted broadcast reconciles on restart and never resends or refunds a revert", async () => {
  const f = fixture();
  const send = f.chain.broadcast;
  f.chain.broadcast = async (raw) => {
    await send(raw);
    throw Error("lost response");
  };
  await assert.rejects(ledger(f.config, f.db, f.chain).submit(f.step(1)));
  const l = ledger(f.config, f.db, f.chain);
  assert.equal(await l.submit(f.step(1)), f.sent[0]);
  f.mine("reverted");
  await l.reconcile();
  await assert.rejects(l.submit(f.step(2)));
  assert.equal(f.rows[0].state, "reverted");
  assert.equal(f.sent.length, 1);
});
test("receipt disappearance fails closed", async () => {
  const f = fixture(),
    l = ledger(f.config, f.db, f.chain);
  await l.submit(f.step(1));
  f.mine();
  await l.reconcile();
  f.chain.receipt = async () => null;
  await assert.rejects(l.submit(f.step(2)));
  assert.equal(f.sent.length, 1);
});
test("budget drift blocked even if signer returns a different transaction", async () => {
  const f = fixture(1900001n);
  await assert.rejects(ledger(f.config, f.db, f.chain).submit(f.step(1)));
  assert.equal(f.rows[0].state, "prepared");
  assert.equal(f.sent.length, 0);
});
test("preflight rejects POST before RPC, rejects wrong origin, hard blocks active flag", async () => {
  const f = fixture();
  const env = {
    SESSION_ENGINE: f.config.engine,
    SESSION_SPONSOR_ADDRESS: f.config.sponsor,
    SESSION_PLAYER: Wallet.createRandom().address,
    SESSION_ORIGIN: "https://pilot.example.org",
    SPONSOR_START_NONCE: "3",
    RELAY_RECOVERY_KEY: f.config.key.toString("hex"),
    SESSION_RELAY_ENABLED: "preflight",
  };
  const h = handler("session", env);
  const res = {
    setHeader() {},
    status(n) {
      this.code = n;
      return this;
    },
    json() {},
    end() {},
  };
  for (const [method, origin, code] of [
    ["OPTIONS", env.SESSION_ORIGIN, 204],
    ["POST", env.SESSION_ORIGIN, 503],
    ["POST", "https://other.example.org", 403],
  ]) {
    await h({ method, headers: { origin } }, res);
    assert.equal(res.code, code);
  }
  assert.throws(() =>
    configuration({ ...env, SESSION_RELAY_ENABLED: "approved-sepolia" }),
  );
  assert.throws(() =>
    parseStep(
      {
        player: f.config.sponsor,
        nonce: 3,
        handle: ZeroHash,
        proof: "0x",
        v: 27,
        r: ZeroHash,
        s: ZeroHash,
      },
      env.SESSION_PLAYER,
    ),
  );
});
test("Supabase errors fail closed and never return upstream messages", async () => {
  const db = database(
    { url: "https://example.supabase.co", secret: "sb_secret_fixture" },
    async () => new Response("untrusted", { status: 503 }),
  );
  await assert.rejects(db("read"), (e) => !e.message.includes("untrusted"));
});
test("Sepolia reconciliation waits for two confirmations and rejects wrong block", async () => {
  const f = fixture(),
    w = Wallet.createRandom();
  const cfg = {
    ...f.config,
    sponsor: w.address,
    signingKey: w.privateKey,
    rpc: "https://example.org",
    active: false,
  };
  const answers = {
    eth_getTransactionReceipt: {
      transactionHash: ZeroHash,
      blockHash: ZeroHash,
      blockNumber: "0x3",
      from: w.address,
      to: cfg.engine,
      status: "0x1",
      gasUsed: "0x5208",
      effectiveGasPrice: "0x2",
    },
    eth_blockNumber: "0x3",
    eth_getBlockByNumber: { hash: ZeroHash },
  };
  const client = sepolia(cfg, async (_, opts) => {
    const { method, id } = JSON.parse(opts.body);
    return Response.json({ id, result: answers[method] });
  });
  assert.equal(await client.receipt(ZeroHash), null);
  answers.eth_blockNumber = "0x4";
  assert.equal((await client.receipt(ZeroHash)).state, "confirmed");
  answers.eth_getBlockByNumber.hash = "wrong";
  await assert.rejects(client.receipt(ZeroHash));
  assert.throws(() => client.broadcast("0x"));
});
test("recover by hash after losing the original request cannot create a replacement", async () => {
  const f = fixture();
  const l = ledger(
    f.config,
    async (op, p) => {
      if (op === "claim") throw Error();
      return f.db(op, p);
    },
    f.chain,
  );
  await assert.rejects(l.submit(f.step(1)));
  const request = f.step(1);
  f.chain.decode = (data) => {
    assert.equal(data, request.data);
    return request;
  };
  f.chain.sign = () => assert.fail();
  const restored = ledger(f.config, f.db, f.chain);
  await assert.rejects(restored.recover(ZeroHash));
  const hash = f.rows[0].hash;
  assert.equal(await restored.recover(hash), hash);
  await assert.rejects(restored.recover(hash));
  assert.deepEqual(f.sent, [hash]);
});
test("preflight admin calls bind only with authenticated access and never output envelopes", async () => {
  const f = fixture(),
    token = "t".repeat(48);
  const env = {
    SESSION_ENGINE: f.config.engine,
    SESSION_SPONSOR_ADDRESS: f.config.sponsor,
    SESSION_PLAYER: Wallet.createRandom().address,
    SESSION_ORIGIN: "https://pilot.example.org",
    SPONSOR_START_NONCE: "3",
    RELAY_RECOVERY_KEY: f.config.key.toString("hex"),
    RELAY_ADMIN_TOKEN: token,
    SESSION_RELAY_ENABLED: "preflight",
  };
  const calls = [];
  const admin = handler("admin", env, {
    database: () => async (op) => {
      calls.push(op);
      return op === "bind" ? true : [];
    },
    sepolia: () => ({ verify: async () => false, funds: async () => {} }),
  });
  const res = {
    setHeader() {},
    status(n) {
      this.code = n;
      return this;
    },
    json(body) {
      this.body = body;
    },
  };
  const req = { method: "POST", headers: {}, body: { action: "bind" } };
  await admin(req, res);
  assert.equal(res.code, 403);
  assert.deepEqual(calls, []);
  req.headers.authorization = "Bearer " + token;
  await admin(req, res);
  assert.deepEqual(res.body, { bound: true });
  req.body.action = "reconcile";
  await admin(req, res);
  assert.deepEqual(res.body, { deployed: false, records: [] });
  req.body.action = "recover-prepared";
  await admin(req, res);
  assert.equal(res.code, 503);
  assert.deepEqual(calls, ["bind", "read", "read"]);
});
