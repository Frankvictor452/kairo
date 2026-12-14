import assert from "node:assert/strict";
import test from "node:test";
import { client, run, image } from "./railway.mjs";

function fixture() {
  const service = { serviceName: "kairo-relay", serviceId: "relay" };
  const volume = { serviceId: "relay", mountPath: "/data", volumeId: "disk" };
  const scope = { projectId: "project", environmentId: "env" };
  const calls = [];
  const api = async (op, args) => {
    calls.push(op);
    switch (op) {
      case "scope":
        return { projectToken: scope };
      case "inventory":
        return {
          environment: {
            projectId: "project",
            serviceInstances: {
              edges: [
                { node: { serviceName: "kairoweb", serviceId: "web" } },
                { node: { ...service } },
              ],
            },
            volumeInstances: { edges: [{ node: volume }] },
          },
        };
      case "domains":
        return { domains: { serviceDomains: [] } };
      case "guard":
        assert.deepEqual(args.input, {
          ...scope,
          serviceId: "relay",
          skipDeploys: true,
          replace: false,
          variables: {
            SESSION_RELAY_ENABLED: "preflight",
            SESSION_LEDGER: "/data",
          },
        });
        return { variableCollectionUpsert: true };
      case "configure":
        assert.equal(args.serviceId, "relay");
        assert.equal(args.environmentId, "env");
        assert.equal(args.input.source.image, image);
        assert.equal(args.input.healthcheckPath, "/health");
        assert.equal(args.input.numReplicas, 1);
        Object.assign(service, args.input);
        return { serviceInstanceUpdate: true };
      case "domain":
        assert.equal(args.input.serviceId, "relay");
        return { serviceDomainCreate: { domain: "test.up.railway.app" } };
      case "deploy":
        assert.deepEqual(args, { serviceId: "relay", environmentId: "env" });
        return { serviceInstanceDeployV2: "id" };
      case "status":
        return {
          deployment: {
            serviceId: "relay",
            environmentId: "env",
            status: "SUCCESS",
          },
        };
      default:
        assert.fail();
    }
  };
  return { service, volume, calls, api };
}
const delay = async () => {};
const health = (mode) => async (url, init) => {
  const origin = "https://pilot.example.org";
  if (url === "https://test.up.railway.app/health")
    return Response.json({ mode, origin, volumeId: "1".repeat(36) });
  assert.equal(init.method, "OPTIONS");
  return new Response(null, {
    status: 204,
    headers: { "Access-Control-Allow-Origin": origin },
  });
};
test("check is read-only", async () => {
  const { calls, api } = fixture();
  await run("check", api);
  assert.deepEqual(calls, ["scope", "inventory", "domains"]);
});
test("deploy only changes the named relay and verifies health and CORS", async () => {
  const { calls, api } = fixture();
  await run("deploy", api, health("preflight"), delay);
  assert.deepEqual(calls, [
    "scope",
    "inventory",
    "domains",
    "guard",
    "configure",
    "inventory",
    "domain",
    "deploy",
    "status",
  ]);
});
test("refuse unsafe targets before mutation", async () => {
  for (const override of [
    { serviceName: "web" },
    { source: { repo: "example/web" } },
    { source: { image: "other" } },
    { numReplicas: 2 },
    { startCommand: "custom" },
    { latestDeployment: { status: "BUILDING" } },
  ]) {
    const { service, api, calls } = fixture();
    Object.assign(service, override);
    await assert.rejects(run("deploy", api));
    assert(!calls.includes("guard"));
  }
  const { volume, api, calls } = fixture();
  volume.mountPath = "/wrong";
  await assert.rejects(run("deploy", api), /data/);
  assert(!calls.includes("guard"));
});
test("reject an active endpoint", async () => {
  await assert.rejects(
    run("deploy", fixture().api, health("active"), delay),
    /preflight identity/,
  );
});
test("project auth stays in headers and provider errors stay out of logs", async () => {
  const api = client("test-only", async (url, opts) => {
    assert.equal(url, "https://backboard.railway.com/graphql/v2");
    assert.equal(opts.headers["Project-Access-Token"], "test-only");
    assert(!opts.body.includes("test-only"));
    return Response.json({ errors: [{ message: "trial test-only" }] });
  });
  await assert.rejects(
    api("scope"),
    (e) => !e.message.includes("test-only") && e.message.includes("trial"),
  );
});
