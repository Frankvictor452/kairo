import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFile } from "node:fs/promises";
import { ledger } from "../lib/ledger.mjs";
import { fixture } from "./fixture.mjs";

// This suite must only connect to the disposable localhost CI database.
const execute = promisify(execFile);
async function sql(query) {
  assert.equal(process.env.KAIRO_DISPOSABLE_DB, "yes");
  const result = await execute("psql", [
    "-X",
    "-h",
    "127.0.0.1",
    "-U",
    "postgres",
    "-d",
    "relay_ci",
    "-Atq",
    "-v",
    "ON_ERROR_STOP=1",
    "-c",
    query,
  ]);
  return result.stdout.trim();
}
test("real PostgreSQL serializes competing workers, persists receipts and caps every attempt", async () => {
  const f = fixture();
  await sql(
    "create role anon; create role authenticated; create role service_role;",
  );
  await sql(await readFile("supabase/migrations/001_pilot.sql", "utf8"));
  const db = async (
    op,
    p = {},
    identity = f.config.identity,
    role = "service_role",
  ) =>
    JSON.parse(
      await sql(
        "set role " +
          role +
          ";select public.kairo_ledger('" +
          op +
          "','" +
          identity +
          "',3,'" +
          JSON.stringify(p).replaceAll("'", "''") +
          "'::jsonb)",
      ),
    );
  await assert.rejects(db("read"));
  for (const role of ["anon", "authenticated"])
    await assert.rejects(db("bind", {}, f.config.identity, role));
  assert.equal(await db("bind"), true);
  await assert.rejects(db("bind", {}, "a".repeat(64)));
  await assert.rejects(sql("set role service_role;delete from kairo.actions"));
  const hits = await Promise.all(Array.from({ length: 25 }, () => db("rate")));
  assert.equal(hits.filter(Boolean).length, 20);
  const record = {
    nonce: 3,
    slot: 1,
    intent: "0x" + "a".repeat(64),
    hash: "0x" + "b".repeat(64),
    envelope: "x".repeat(160),
    reserved: "190000000000000",
  };
  await assert.rejects(
    db("reserve", { ...record, reserved: "190000000000001" }),
  );
  await assert.rejects(db("reserve", { ...record, nonce: 4 }));
  const worker = () => ledger(f.config, db, f.chain);
  const results = await Promise.allSettled(
    Array.from({ length: 10 }, () => worker().submit(f.step(1))),
  );
  assert(results.some((x) => x.status === "fulfilled"));
  assert.equal(f.sent.length, 1);
  assert.equal((await db("read"))[0].hash, f.sent[0]);
  await assert.rejects(worker().submit(f.step(2)));
  f.mine();
  await worker().reconcile();
  await assert.rejects(db("reserve", { ...record, slot: 2, nonce: 3 }));
  for (let i = 2; i <= 5; i++) {
    await worker().submit(f.step(i));
    await worker().reconcile();
  }
  await assert.rejects(db("reserve", { ...record, slot: 6, nonce: 8 }));
  const rows = await db("read");
  assert.deepEqual(
    rows.map((r) => r.sponsor_nonce),
    [3, 4, 5, 6, 7],
  );
  assert.equal(
    rows.reduce((a, r) => a + r.reserved, 0),
    950000000000000,
  );
  assert.equal(f.sent.length, 5);
  assert(rows.every((r) => r.fee === 15000000 && r.state === "confirmed"));
});
