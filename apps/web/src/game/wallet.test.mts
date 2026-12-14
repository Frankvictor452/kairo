import assert from "node:assert/strict";
import test from "node:test";
import { EventEmitter } from "node:events";
import { createWalletClient, custom } from "viem";
import { sepolia } from "viem/chains";
import { authorize } from "../chain/remote.mts";
import { links, savedChoice, resolveProjectId } from "../chain/wallet.mts";
import { rejected } from "./rules.mts";
const uri = "wc:" + "a".repeat(64) + "@2?relay-protocol=irn&fixture=offline";
const account = "0x1111111111111111111111111111111111111111";
const methods = [
  "personal_sign",
  "eth_signTypedData_v4",
  "eth_sendTransaction",
];
function fixture() {
  const events = new EventEmitter();
  const calls: string[] = [];
  const relay = Object.assign(events, {
    session: undefined as
      | undefined
      | {
          expiry: number;
          topic: string;
          namespaces: { eip155: { accounts: string[]; methods: string[] } };
        },
    connect: async () => {
      calls.push("connect");
      events.emit("display_uri", uri);
      relay.session = {
        topic: "offline",
        expiry: Date.now() / 1000 + 20,
        namespaces: {
          eip155: {
            accounts: ["eip155:11155111:" + account],
            methods: [...methods],
          },
        },
      };
    },
    disconnect: async () => {
      relay.session = undefined;
    },
    setDefaultChain: (c: string) => assert.equal(c, "eip155:11155111"),
    request: async ({ method }: { method: string }, chain: string) => {
      assert.equal(chain, "eip155:11155111");
      calls.push(method);
      if (method === "eth_chainId") return sepolia.id;
      throw Object.assign(Error("Offline rejection"), { code: 4001 });
    },
  });
  return {
    relay,
    wc: relay as unknown as Parameters<typeof authorize>[0],
    calls,
  };
}
test("pairing links retain the exact URI and reject non-WalletConnect input", () => {
  const l = links(uri);
  for (const url of [l.trust, l.metamask])
    assert.equal(new URL(url).searchParams.get("uri"), uri);
  assert.equal(l.other, uri);
  assert.throws(() => links("javascript:alert(1)"));
  assert.equal(savedChoice("remote"), "remote");
  assert.equal(savedChoice(uri), undefined);
  assert(rejected({ code: 5000 }));
});
test("pair once, remove pairing listener, restore without new approval, reject session changes", async () => {
  const { wc, relay, calls } = fixture();
  const displayed: string[] = [];
  await authorize(wc, false, (u) => displayed.push(u));
  assert.deepEqual(displayed, [uri, ""]);
  assert.equal(relay.listenerCount("display_uri"), 0);
  const provider = await authorize(wc, true, () => assert.fail());
  assert.equal(await provider.request({ method: "eth_chainId" }), "0xaa36a7");
  assert.deepEqual(calls, ["connect", "eth_chainId"]);
  await relay.disconnect();
  await assert.rejects(provider.request({ method: "eth_chainId" }));
  await assert.rejects(authorize(wc, true, () => assert.fail()));
});
test("fail closed for unsupported private read signer or wrong network", async () => {
  for (const wrongChain of [true, false]) {
    const { wc, relay } = fixture();
    await relay.connect();
    if (wrongChain)
      relay.session!.namespaces.eip155.accounts = ["eip155:1:" + account];
    else
      relay.session!.namespaces.eip155.methods = [
        "personal_sign",
        "eth_sendTransaction",
      ];
    await assert.rejects(authorize(wc, true, () => assert.fail()));
    assert.equal(relay.session, undefined);
  }
});
test("Viem routes message and typed data requests to the selected offline relay", async () => {
  const { wc, calls } = fixture();
  const provider = await authorize(wc, false, () => {});
  const wallet = createWalletClient({
    account,
    chain: sepolia,
    transport: custom(provider, { retryCount: 0 }),
  });
  await assert.rejects(wallet.signMessage({ message: "offline" }));
  await assert.rejects(
    wallet.signTypedData({
      domain: { chainId: sepolia.id },
      types: { Test: [{ name: "test", type: "bool" }] },
      primaryType: "Test",
      message: { test: true },
    }),
  );
  assert(calls.includes("personal_sign"));
  assert(calls.includes("eth_signTypedData_v4"));
});

test("Reown configuration uses the public fallback for missing or blank values and honors overrides", () => {
  assert.match(resolveProjectId(), /^[a-f0-9]{32}$/);
  assert.equal(resolveProjectId("  "), resolveProjectId());
  assert.equal(
    resolveProjectId("  deployment-override  "),
    "deployment-override",
  );
});

import { bounded } from "../chain/engine.mts";
test("an unresponsive engine read releases the connection flow on timeout", async () => {
  await assert.rejects(
    bounded(new Promise(() => {}), 10, "Engine timeout"),
    /Engine timeout/,
  );
  assert.equal(await bounded(Promise.resolve("retry"), 50, "timeout"), "retry");
});
