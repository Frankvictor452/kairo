import assert from "node:assert/strict";
import { timingSafeEqual } from "node:crypto";
import { getAddress, ZeroAddress } from "ethers";
import { digest, database, ledger } from "./ledger.mjs";
import { parseStep, sepolia } from "./chain.mjs";

// A separate reviewed release must pin a verified deployment before any live writes.
const approvedEngine = null;
export function configuration(env) {
  const engine = getAddress(env.SESSION_ENGINE),
    sponsor = getAddress(env.SESSION_SPONSOR_ADDRESS),
    player = getAddress(env.SESSION_PLAYER);
  assert(new Set([engine, sponsor, player, ZeroAddress]).size === 4);
  const origin = env.SESSION_ORIGIN;
  assert(new URL(origin).origin === origin && origin.startsWith("https://"));
  assert(/^[0-9a-f]{64}$/i.test(env.RELAY_RECOVERY_KEY));
  const key = Buffer.from(env.RELAY_RECOVERY_KEY, "hex");
  assert(/^(0|[1-9][0-9]{0,12})$/.test(env.SPONSOR_START_NONCE));
  const base = Number(env.SPONSOR_START_NONCE);
  const active = env.SESSION_RELAY_ENABLED === "approved-sepolia";
  assert(
    env.SESSION_RELAY_ENABLED === "preflight" ||
      (active && approvedEngine === engine),
  );
  const identity = digest(
    JSON.stringify([11155111, engine, sponsor, player, base, digest(key)]),
  );
  return {
    engine,
    sponsor,
    player,
    origin,
    key,
    base,
    identity,
    active,
    url: env.SUPABASE_URL,
    secret: env.SUPABASE_SECRET_KEY,
    rpc: env.SEPOLIA_RPC_URL,
    signingKey: env.SESSION_SPONSOR_KEY,
  };
}
export function handler(
  route,
  env = process.env,
  services = { database, sepolia },
) {
  return async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    const send = (code, value = {}) => res.status(code).json(value);
    try {
      const c = configuration(env);
      if (route === "session") {
        if (req.headers.origin !== c.origin) return send(403);
        res.setHeader("Access-Control-Allow-Origin", c.origin);
        res.setHeader("Vary", "Origin");
        res.setHeader("Access-Control-Allow-Headers", "Content-Type");
        res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
        if (req.method === "OPTIONS") return res.status(204).end();
        if (!c.active) return send(503, { mode: "preflight" });
        if (
          req.method !== "POST" ||
          !/^application\/json(?:;|$)/i.test(req.headers["content-type"] || "")
        )
          return send(405);
      } else if (route === "admin") {
        const token = env.RELAY_ADMIN_TOKEN;
        if (
          req.method !== "POST" ||
          !token ||
          token.length < 32 ||
          !timingSafeEqual(
            Buffer.from(digest("Bearer " + token)),
            Buffer.from(digest(req.headers.authorization || "")),
          )
        )
          return send(403);
      } else if (req.method !== "GET") return send(405);
      const db = services.database(c);
      const chain = services.sepolia(c);
      const storage = ledger(c, db, chain);
      if (route === "admin" && req.body?.action === "bind") {
        assert(!c.active);
        await chain.verify();
        await chain.funds(c.base, 5);
        assert((await db("bind")) === true);
        return send(200, { bound: true });
      }
      if (route === "health") {
        await storage.read();
        return send(200, {
          mode: c.active ? "active" : "preflight",
          engine: c.engine,
          sponsor: c.sponsor,
          origin: c.origin,
        });
      }
      if (route === "admin") {
        if (req.body?.action === "recover-prepared") {
          assert(
            c.active && (await db("rate")) === true && (await chain.verify()),
          );
          return send(200, { hash: await storage.recover(req.body.hash) });
        }
        assert(req.body?.action === "reconcile");
        const deployed = await chain.verify();
        const rows = await storage.reconcile();
        if (!rows.length) await chain.funds(c.base, 5);
        const records = (await storage.read()).map(
          ({ slot, sponsor_nonce, hash, state, block_number, gas, fee }) => ({
            slot,
            sponsor_nonce,
            hash,
            state,
            block_number,
            gas,
            fee,
          }),
        );
        return send(200, { deployed, records });
      }
      assert(route === "session" && c.active);
      if ((await db("rate")) !== true) return send(429);
      if (Buffer.byteLength(JSON.stringify(req.body)) > 20000) return send(413);
      const step = parseStep(req.body, c.player);
      assert(await chain.verify());
      return send(200, { hash: await storage.submit(step) });
    } catch {
      return send(503, {
        error: "Relay unavailable. Reconcile before retrying.",
      });
    }
  };
}
