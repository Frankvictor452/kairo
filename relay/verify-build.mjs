import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const json = (path) => JSON.parse(readFileSync(path, "utf8"));
assert.equal(json("package.json").name, "kairo-supabase-relay");
assert.equal(json("vercel.json").outputDirectory, "public");
assert.deepEqual(readdirSync("public"), ["index.json"]);
assert.deepEqual(json("public/index.json"), {
  service: "kairo-relay",
  health: "/api/health",
});
const entries = ["admin.mjs", "health.mjs", "session.mjs"];
assert.deepEqual(readdirSync("api").sort(), entries);
for (const entry of entries) {
  const route = await import("./api/" + entry);
  assert.equal(typeof route.default, "function");
}
console.log("KAIRO relay only | admin, health, session | static root public/");
