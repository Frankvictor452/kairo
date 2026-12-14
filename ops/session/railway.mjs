import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";

export const image =
  "ghcr.io/frankvictor452/kairo-relay@sha256:94b9dfb5084d9729042cc8e666d6a9b3362ee80d1409dd0256bfac89d446ee45";
const priorTag =
  "ghcr.io/frankvictor452/kairo-relay:sha-da8642bfc934bc22bea2af47eb3beedaf01aa8d5-49254244545-1";
class Stop extends Error {}
function requireCheck(ok, message) {
  if (!ok) throw new Stop(message);
}

export const queries = {
  scope: "query Scope { projectToken { projectId environmentId } }",
  projectServices: `query ProjectServices($projectId:String!){project(id:$projectId){services(first:100){edges{node{id name}}}}}`,
  settings: `query Settings($environmentId:String!){environment(id:$environmentId){variables(first:100){pageInfo{hasNextPage} edges{node{name serviceId}}}}}`,
  inventory: `query Inventory($environmentId:String!) {
 environment(id:$environmentId) {
 projectId name
 serviceInstances(first:100) { pageInfo{hasNextPage} edges { node { serviceId serviceName service { name } source { repo image } startCommand cronSchedule preDeployCommand numReplicas healthcheckPath latestDeployment {id status} } } }
 volumeInstances(first:100) { pageInfo{hasNextPage} edges { node { serviceId mountPath volumeId } } }
 }
 }`,
  domains: `query Domains($projectId:String!,$environmentId:String!,$serviceId:String!) {
 domains(projectId:$projectId,environmentId:$environmentId,serviceId:$serviceId){serviceDomains{domain}} }`,
  guard: `mutation Guard($input:VariableCollectionUpsertInput!){variableCollectionUpsert(input:$input)}`,
  configure: `mutation Configure($serviceId:String!,$environmentId:String!,$input:ServiceInstanceUpdateInput!){
 serviceInstanceUpdate(serviceId:$serviceId,environmentId:$environmentId,input:$input)}`,
  domain: `mutation Domain($input:ServiceDomainCreateInput!){serviceDomainCreate(input:$input){domain}}`,
  deploy: `mutation Deploy($serviceId:String!,$environmentId:String!){
 serviceInstanceDeployV2(serviceId:$serviceId,environmentId:$environmentId)}`,
  status: `query Status($id:String!){deployment(id:$id){status serviceId environmentId}}`,
};

export function client(token, request = fetch) {
  requireCheck(
    token,
    "Set RAILWAY_TOKEN in the railway-preflight GitHub environment.",
  );
  return async (operation, variables = {}) => {
    const response = await request("https://backboard.railway.com/graphql/v2", {
      method: "POST",
      headers: {
        "Project-Access-Token": token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ query: queries[operation], variables }),
      redirect: "error",
      signal: AbortSignal.timeout(20000),
    });
    requireCheck(
      response.ok,
      operation +
        " failed with Railway HTTP " +
        response.status +
        ". Check token scope, plan and API quota.",
    );
    const { data, errors } = await response.json();
    if (errors?.length) {
      const reason = errors.map((e) => e.message).join(" ");
      const hint = /trial|billing|upgrade|credit|subscription/i.test(reason)
        ? "Check trial restrictions and credit."
        : /permission|unauthor|forbidden|access/i.test(reason)
          ? "Check project token and environment permissions."
          : /image|registry|digest/i.test(reason)
            ? "Railway rejected the image. Check registry and plan access."
            : "Check the Railway project activity and settings.";
      throw new Stop(operation + " rejected. " + hint);
    }
    requireCheck(data, operation + " returned no data.");
    return data;
  };
}

const required = [
  "SESSION_ENGINE",
  "SESSION_PLAYER",
  "SESSION_ORIGIN",
  "SESSION_SPONSOR_ADDRESS",
  "SEPOLIA_RPC_URL",
  "SESSION_SPONSOR_KEY",
];

const near = (name) => /^kairo[-_ .]*relay$/i.test(name.trim());
const candidate = (s) => near(s.serviceName) || near(s.service.name);
function describe(env, settings, log) {
  log("Railway environment " + JSON.stringify(env.name));
  for (const { node: s } of env.serviceInstances.edges) {
    const mounts = env.volumeInstances.edges.filter(
      (e) => e.node.serviceId === s.serviceId,
    );
    const report = {
      service: s.service.name,
      instance: s.serviceName,
      latest: s.latestDeployment?.status ?? "none",
      volumeCount: mounts.length,
      dataMount: mounts.some((e) => e.node.mountPath === "/data"),
    };
    if (candidate(s) && !settings.pageInfo.hasNextPage) {
      const names = new Set(
        settings.edges
          .filter((e) => e.node.serviceId === s.serviceId)
          .map((e) => e.node.name),
      );
      report.missing = required.filter((n) => !names.has(n));
      report.setByWorkflow = ["SESSION_RELAY_ENABLED", "SESSION_LEDGER"].filter(
        (n) => !names.has(n),
      );
    }
    log("Service inventory " + JSON.stringify(report));
  }
}
async function target(env, projectId, api) {
  requireCheck(env.projectId === projectId, "Wrong project.");
  const services = env.serviceInstances.edges.map((e) => e.node);
  requireCheck(
    !env.serviceInstances.pageInfo?.hasNextPage &&
      !env.volumeInstances.pageInfo?.hasNextPage,
    "Incomplete Railway inventory.",
  );
  const matches = services.filter(candidate);
  if (!matches.length) {
    const project = (await api("projectServices", { projectId })).project;
    const names = project.services.edges.map((e) => e.node.name);
    if (names.includes("kairo-relay"))
      throw new Stop(
        "The project contains kairo-relay but the selected environment lacks that instance. Check token environment and apply staged relay changes.",
      );
    if (names.some(near))
      throw new Stop(
        "Rename the existing relay exactly kairo-relay and apply the change.",
      );
    throw new Stop(
      "No kairo-relay found in this project. Verify project selection and saved service name. Environment instance count: " +
        services.length,
    );
  }
  requireCheck(
    matches.length === 1 && matches[0].serviceId,
    "Multiple or incomplete relay instances. Check service identity.",
  );
  const s = matches[0];
  requireCheck(
    near(s.service.name) && near(s.serviceName),
    "Relay and instance names disagree. No changes made.",
  );
  const volumes = env.volumeInstances.edges
    .map((e) => e.node)
    .filter((v) => v.serviceId === s.serviceId);
  requireCheck(
    volumes.length === 1 &&
      volumes[0].mountPath === "/data" &&
      volumes[0].volumeId,
    "Attach one persistent volume at /data to kairo-relay. No storage changes made.",
  );
  requireCheck(
    !s.source?.repo &&
      (!s.source?.image || [image, priorTag].includes(s.source.image)),
    "Unexpected source. Check kairo-relay before changing it.",
  );
  requireCheck(
    !s.startCommand &&
      !s.cronSchedule &&
      !s.preDeployCommand?.length &&
      !(s.numReplicas > 1),
    "Clear custom commands and use a single relay replica.",
  );
  return { ...s, volume: volumes[0].volumeId };
}

export async function run(
  mode,
  api,
  request = fetch,
  delay = sleep,
  log = () => {},
) {
  requireCheck(["check", "deploy"].includes(mode), "Invalid mode.");
  const {
    projectToken: { projectId, environmentId },
  } = await api("scope");
  requireCheck(projectId && environmentId, "Missing project token scope.");
  const inspect = async () =>
    target(
      (await api("inventory", { environmentId })).environment,
      projectId,
      api,
    );
  const env = (await api("inventory", { environmentId })).environment;
  requireCheck(env.projectId === projectId, "Wrong project.");
  const settings = (await api("settings", { environmentId })).environment
    .variables;
  if (mode === "check") describe(env, settings, log);
  const s = await target(env, projectId, api);
  const names = new Set(
    settings.edges
      .filter((e) => e.node.serviceId === s.serviceId)
      .map((e) => e.node.name),
  );
  const missing = required.filter((name) => !names.has(name));
  if (missing.length && settings.pageInfo.hasNextPage)
    throw new Stop(
      "Variable inventory incomplete. Check pagination before deployment.",
    );
  requireCheck(
    !missing.length,
    "Missing service settings: " + missing.join(", "),
  );
  const ids = { environmentId, serviceId: s.serviceId };
  const scope = { ...ids, projectId };
  const domains = (await api("domains", scope)).domains.serviceDomains;
  requireCheck(domains.length <= 1, "Ambiguous Railway domains.");
  log("Found one kairo-relay with a persistent /data volume.");
  if (mode === "check") {
    log(
      "Read-only scope check passed. Runtime credentials have not been tested.",
    );
    return;
  }
  requireCheck(
    !["QUEUED", "BUILDING", "DEPLOYING", "WAITING", "INITIALIZING"].includes(
      s.latestDeployment?.status,
    ),
    "Deployment already pending.",
  );
  const guard = await api("guard", {
    input: {
      ...scope,
      skipDeploys: true,
      replace: false,
      variables: {
        SESSION_RELAY_ENABLED: "preflight",
        SESSION_LEDGER: "/data",
      },
    },
  });
  requireCheck(
    guard.variableCollectionUpsert,
    "Preflight variable update failed.",
  );
  const updated = await api("configure", {
    ...ids,
    input: {
      source: { image },
      healthcheckType: "HTTP",
      healthcheckPath: "/health",
      healthcheckTimeout: 180,
      numReplicas: 1,
    },
  });
  requireCheck(updated.serviceInstanceUpdate, "Image update failed.");
  const configured = await inspect();
  requireCheck(
    configured.serviceId === s.serviceId &&
      configured.volume === s.volume &&
      configured.source?.image === image &&
      configured.healthcheckPath === "/health",
    "Source, health check or volume mismatch. Stop and review Railway.",
  );
  const host =
    domains[0]?.domain ??
    (await api("domain", { input: ids })).serviceDomainCreate.domain;
  requireCheck(
    /^[a-z0-9-]+\.up\.railway\.app$/.test(host),
    "Expected a generated Railway HTTPS domain.",
  );
  const deployment = configured.latestDeployment;
  const id =
    deployment?.id && deployment.id !== s.latestDeployment?.id
      ? deployment.id
      : (await api("deploy", ids)).serviceInstanceDeployV2;
  requireCheck(id, "Railway did not return a deployment ID.");
  log("Railway accepted the preflight deployment.");
  for (let i = 0; i < 24; i++) {
    await delay(10000);
    const { deployment: d } = await api("status", { id });
    requireCheck(
      d.serviceId === s.serviceId && d.environmentId === environmentId,
      "Deployment scope mismatch.",
    );
    requireCheck(
      ![
        "FAILED",
        "CRASHED",
        "REMOVED",
        "SKIPPED",
        "CANCELED",
        "NEEDS_APPROVAL",
      ].includes(d.status),
      "Deployment stopped. Check Railway volume, variables, RPC egress and trial status.",
    );
    if (d.status !== "SUCCESS") continue;
    const url = "https://" + host;
    for (let attempt = 0; attempt < 8; attempt++) {
      try {
        const options = {
          redirect: "error",
          signal: AbortSignal.timeout(8000),
        };
        const response = await request(url + "/health", options);
        if (response.ok) {
          const health = await response.json();
          requireCheck(
            health.mode === "preflight" &&
              /^[0-9a-f-]{36}$/.test(health.volumeId) &&
              new URL(health.origin).protocol === "https:",
            "Unexpected preflight identity.",
          );
          const cors = await request(url + "/session", {
            ...options,
            method: "OPTIONS",
            headers: {
              Origin: health.origin,
              "Access-Control-Request-Method": "POST",
            },
          });
          requireCheck(
            cors.status === 204 &&
              cors.headers.get("access-control-allow-origin") === health.origin,
            "Relay origin check failed.",
          );
          log("Verified preflight health and CORS:", url + "/health");
          return;
        }
      } catch (e) {
        if (e instanceof Stop) throw e;
      }
      await delay(5000);
    }
    throw new Stop(
      "Railway deployed but public health could not be verified. Check DNS and routing.",
    );
  }
  throw new Stop("Timed out. Check the current deployment before retrying.");
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    await run(
      process.argv[2],
      client(process.env.RAILWAY_TOKEN),
      fetch,
      sleep,
      console.log,
    );
  } catch (e) {
    console.error(
      e instanceof Stop
        ? e.message
        : "Railway request failed. Check API availability and configuration.",
    );
    process.exitCode = 1;
  }
}
