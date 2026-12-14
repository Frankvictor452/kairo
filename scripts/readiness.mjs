// Offline EIP-1193 boundary checks. Never connects to an RPC or signs a message.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const origin = "http://127.0.0.1:" + (process.env.PORT ?? "3100");
  for (const file of [
    "/",
    "/tfhe_bg.wasm",
    "/kms_lib_bg.wasm",
    "/workerHelpers.js",
    "/zama/relayer-sdk-js.js",
    "/load-sdk.js",
  ]) {
    const res = await fetch(origin + file, { method: "HEAD" });
    console.log(file, res.status, res.headers.get("content-type"));
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("cross-origin-opener-policy"), "same-origin");
    assert.equal(
      res.headers.get("cross-origin-embedder-policy"),
      "require-corp",
    );
    if (file.endsWith("wasm"))
      assert.match(res.headers.get("content-type"), /^application\/wasm/);
  }
  for (const mobile of [false, true]) {
    const p = await browser.newPage({
      isMobile: mobile,
      hasTouch: mobile,
      viewport: mobile
        ? { width: 740, height: 360 }
        : { width: 980, height: 520 },
    });
    const reads = [];
    let offline = true;
    await p.route("**/*", async (r) => {
      const u = new URL(r.request().url());
      if (
        ["ethereum-sepolia-rpc.publicnode.com", "sepolia.drpc.org"].includes(
          u.hostname,
        )
      ) {
        const body = r.request().postDataJSON();
        reads.push([u.hostname, body.method]);
        if (offline) return r.abort();
        return r.fulfill({
          json: {
            jsonrpc: "2.0",
            id: body.id,
            result: body.method === "eth_chainId" ? "0xaa36a7" : "0x00",
          },
          headers: { "access-control-allow-origin": "*" },
        });
      }
      if (u.origin !== "https://kairo.test") return r.abort();
      await r.fulfill({
        response: await r.fetch({ url: origin + u.pathname + u.search }),
      });
    });
    await p.addInitScript(() => {
      sessionStorage.setItem("intro", "1");
      let chain = "0x1";
      window.calls = [];
      window.ethereum = {
        on() {},
        removeListener() {},
        async request({ method, params }) {
          window.calls.push(method);
          if (method === "eth_chainId") return chain;
          if (method === "wallet_switchEthereumChain") {
            chain = params[0].chainId;
            window.switched = chain;
            return null;
          }
          if (method === "eth_requestAccounts" && !window.approve)
            throw Object.assign(new Error("rejected"), { code: 4001 });
          if (["eth_accounts", "eth_requestAccounts"].includes(method))
            return ["0x1111111111111111111111111111111111111111"];
          if (method === "eth_getCode") return "0x00";
          throw Object.assign(new Error("unsupported"), { code: 4200 });
        },
      };
    });
    await p.goto("https://kairo.test/");
    await p.getByText("Play adventure", { exact: false }).click();
    assert.equal(
      await p.locator(".walletLink").getAttribute("href"),
      "https://link.metamask.io/dapp/kairo.test/",
    );
    if (mobile) await p.screenshot({ path: "/tmp/wallet-https.png" });
    const connect = async () => {
      await p.locator(".dialog").getByText("Connect wallet").click();
      const remote = p.getByText("WalletConnect · Mobile or QR");
      await remote.waitFor();
      assert(await remote.isEnabled());
      assert.equal(await p.getByText(/Reown ID missing/).count(), 0);
      await p.getByText("Browser wallet", { exact: true }).click();
    };
    await connect();
    await p.getByText("Trail interrupted").waitFor();
    console.log(
      "rejection",
      await p.evaluate(() => window.calls),
      await p.locator(".dialog p").innerText(),
    );
    await p.getByText(/Wallet request declined/).waitFor({ timeout: 3000 });
    await p.getByText("Continue", { exact: true }).click();
    await p.evaluate(() => (window.approve = true));
    await p.getByText("Play adventure", { exact: false }).click();
    await connect();
    await p.getByText("Trail interrupted").waitFor();
    const { calls, switched } = await p.evaluate(() => ({
      calls: window.calls,
      switched: window.switched,
    }));
    console.log({ mobile, calls, switched });
    assert.equal(Number(switched), 11155111);
    assert(!calls.includes("eth_getCode"));
    assert.equal(new Set(reads.map(([host]) => host)).size, 2);
    assert.match(await p.locator("nav").innerText(), /0x1111…1111/);
    await p.getByText(/Sepolia RPCs did not respond/).waitFor();
    offline = false;
    await p.getByText("Retry verification").click();
    await p.getByText(/bytecode mismatch/).waitFor();
    assert.equal(
      await p.evaluate(
        () => window.calls.filter((x) => x === "eth_requestAccounts").length,
      ),
      2,
    );
    assert.equal(
      reads.filter(([, method]) => method === "eth_getCode").length,
      1,
    );
    assert(!calls.some((x) => /send|sign/i.test(x)));
    await p.evaluate(() => localStorage.setItem("kairo.wallet.v1", "injected"));
    await p.reload();
    await p.getByText(/bytecode mismatch/).waitFor();
    const resumed = await p.evaluate(() => window.calls);
    assert(
      resumed.includes("eth_accounts") &&
        !resumed.includes("eth_requestAccounts"),
    );
    console.log("Restored provider rechecked and rejected mismatched runtime");
    await p.close();
  }
} finally {
  await browser.close();
}
