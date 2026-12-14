import assert from "node:assert/strict";
import test from "node:test";
import { client, run, image } from "./railway.mjs";

function fixture() {
  const service = {
    service: { name: "kairo-relay" },
    serviceName: "kairo-relay",
    serviceId: "relay",
  };
  const volume = { serviceId: "relay", mountPath: "/data", volumeId: "disk" };
  const scope = { projectId: "project", environmentId: "env" };
  const calls = [];
  const api = async (op, args) => {
    calls.push(op);
    switch (op) {
      case "scope":
        return { projectToken: scope };
      case "settings":
        return {
          environment: {
            variables: {
              pageInfo: { hasNextPage: false },
              edges: [
                "SESSION_ENGINE",
                "SESSION_PLAYER",
                "SESSION_ORIGIN",
                "SESSION_SPONSOR_ADDRESS",
                "SEPOLIA_RPC_URL",
                "SESSION_SPONSOR_KEY",
              ].map((name) => ({ node: { serviceId: "relay", name } })),
            },
          },
        };
      case "inventory":
        return {
          environment: {
            projectId: "project",
            serviceInstances: {
              edges: [
                {
                  node: {
                    service: { name: "kairoweb" },
                    serviceName: "kairoweb",
                    serviceId: "web",
                  },
                },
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
  assert.deepEqual(calls, ["scope", "inventory", "settings", "domains"]);
});
test("deploy only changes the named relay and verifies health and CORS", async () => {
  const { calls, api } = fixture();
  await run("deploy", api, health("preflight"), delay);
  assert.deepEqual(calls, [
    "scope",
    "inventory",
    "settings",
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
test("distinguishes project service from missing environment instance", async () => {
  const { api, calls } = fixture();
  const lookup = async (op, args) => {
    if (op === "projectServices")
      return {
        project: {
          services: { edges: [{ node: { name: "kairo-relay", id: "relay" } }] },
        },
      };
    const data = await api(op, args);
    if (op === "inventory") data.environment.serviceInstances.edges.pop();
    return data;
  };
  await assert.rejects(run("deploy", lookup), /selected environment lacks/);
  assert(!calls.includes("guard"));
});
test("only reports missing relay variable names and never reads values", async () => {
  const { api, calls } = fixture();
  const lookup = async (op, args) => {
    const data = await api(op, args);
    if (op === "settings")
      data.environment.variables.edges.at(-1).node.serviceId = "web";
    return data;
  };
  await assert.rejects(
    run("deploy", lookup),
    /Missing service settings: SESSION_SPONSOR_KEY/,
  );
  assert(!calls.includes("guard"));
});
test("reports service and instance labels, allowing one separator variant without printing settings", async () => {
  const { api, service } = fixture();
  Object.assign(service, {
    serviceName: "Kairo Relay",
    service: { name: "kairo_relay" },
  });
  const lines = [];
  await run("check", api, health("preflight"), delay, (line) =>
    lines.push(line),
  );
  assert.match(lines.join(" "), /Kairo Relay/);
  assert.match(lines.join(" "), /kairoweb/);
  assert.match(lines.join(" "), /"dataMount":true/);
  assert.doesNotMatch(lines.join(" "), /SESSION_SPONSOR_KEY/);
});
test("a second spelling of the relay blocks all changes", async () => {
  const { api, calls } = fixture();
  const lookup = async (op, args) => {
    const result = await api(op, args);
    if (op === "inventory")
      result.environment.serviceInstances.edges.push({
        node: {
          serviceId: "second",
          serviceName: "KairoRelay",
          service: { name: "KairoRelay" },
        },
      });
    return result;
  };
  await assert.rejects(run("deploy", lookup), /Multiple/);
  assert(!calls.includes("guard"));
});
