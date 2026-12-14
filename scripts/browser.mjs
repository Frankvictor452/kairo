import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
  });
  try {
    const intro = await b.newPage({ viewport: { width: 1000, height: 540 } });
    await intro.goto(`http://127.0.0.1:${process.env.PORT ?? "3100"}/`, {
      waitUntil: "domcontentloaded",
    });
    for (const [frame, n] of [
      [1100, "opening"],
      [3050, "zama"],
    ]) {
      await intro.evaluate((time) => {
        for (const a of document
          .querySelector(".intro")
          .getAnimations({ subtree: true })) {
          a.pause();
          a.currentTime = time;
        }
      }, frame);
      await intro.screenshot({ path: "/tmp/" + n + ".png" });
    }
    await intro.close();
    const p = await b.newPage({
      hasTouch: true,
      viewport: { width: 1120, height: 610 },
    });
    p.on("pageerror", (e) => console.log(e.message.slice(0, 280)));
    p.on("console", (e) => {
      if (e.type() === "error") console.log(e.text().slice(0, 220));
    });
    await p.goto(`http://127.0.0.1:${process.env.PORT ?? "3100"}/`);
    const wait = (t) => p.waitForTimeout(t),
      click = (t) =>
        p
          .getByRole("button", { name: t, exact: true })
          .click({ timeout: 30000 }),
      shot = async (n) => {
        await wait(600);
        await p.screenshot({ path: "/tmp/" + n + ".png" });
      };
    await p.waitForSelector("canvas");
    await wait(4700);
    await shot("menu");
    await p.screenshot({
      path: "/tmp/protagonist.png",
      clip: { x: 600, y: 0, width: 505, height: 610 },
    });
    await click("Settings");
    for (const preset of ["Low", "Medium", "High", "Auto"]) {
      await click(preset);
      await p
        .locator("button[aria-pressed=true]")
        .filter({ hasText: preset })
        .waitFor();
    }
    await click("Continue");
    console.log("presets ok");

    await p.setViewportSize({ width: 390, height: 844 });
    await p.getByText(/Rotate to landscape/).waitFor();
    console.log("portrait ok");
    await p.setViewportSize({ width: 740, height: 360 });
    await click("Play adventure →");
    await shot("wallet");
    await click("Offline practice · no blockchain");
    await wait(1650);
    await shot("tutorial");
    const fps = await p.evaluate(
      () =>
        new Promise((resolve) => {
          let i = 0,
            t = performance.now();
          function f() {
            if (++i === 12) resolve(12000 / (performance.now() - t));
            else requestAnimationFrame(f);
          }
          requestAnimationFrame(f);
        }),
    );
    console.log("fps", fps);
    for (const [i, label] of [
      "Take the oath",
      "Leave the village",
      "1",
      "☀ Sun",
      "Scan west",
      "Scan east",
      "3",
      "Return through the gate",
    ].entries()) {
      const pad = await p.locator(".pad").boundingBox();
      const touch = await p.context().newCDPSession(p);
      if (i === 1)
        await touch.send("Input.dispatchTouchEvent", {
          type: "touchStart",
          touchPoints: [{ x: pad.x + pad.width / 2, y: pad.y + 4 }],
        });
      else if (i) await p.keyboard.down("w");
      try {
        await p.waitForSelector(".act:enabled", { timeout: 45000 });
      } catch (e) {
        await shot("stuck");
        throw e;
      }
      if (i === 1)
        await touch.send("Input.dispatchTouchEvent", {
          type: "touchEnd",
          touchPoints: [],
        });
      else await p.keyboard.up("w");
      await touch.detach();
      console.log("at", label);
      if (i >= 1 && i <= 6)
        await shot(
          ["", "village", "trap", "guardian", "mobile", "east", "shrine"][i],
        );
      if (i === 1) await p.locator(".act").tap();
      else await p.keyboard.press(i === 4 ? "f" : "e");
      await p.waitForSelector(".dialog");
      if (i === 7) await shot("extraction");
      if ([2, 3, 6].includes(i)) await shot("choice" + i);
      await click(label);
      if ([4, 5, 6].includes(i)) {
        await p.waitForSelector(".dialog");
        if (i === 5) await shot("scanner");
        await click("Continue");
      }
    }
    await p.getByText(/First relic returned/).waitFor();
    await shot("result");
    await p.reload();
    await p.waitForSelector(".home");
    await p.getByText("Connect wallet").click();
    await p.getByText("Browser wallet", { exact: true }).click();
    await p.getByText("Trail interrupted").waitFor();
    console.log("No wallet fallback passed");
    console.log(
      await p.evaluate(async () => {
        await import("/load-sdk.js");
        await window.kairoSDK.initSDK({ thread: 2 });
        return [
          crossOriginIsolated,
          typeof window.kairoSDK.createInstance,
          window.kairoSDK.SepoliaConfig.chainId,
        ];
      }),
    );
    await p.evaluate(() => {
      window.ext = document
        .querySelector("canvas")
        .getContext("webgl2")
        .getExtension("WEBGL_lose_context");
      window.ext.loseContext();
    });
    const fallback = p.getByText(/Graphics interrupted/);
    await fallback.waitFor();
    await p.evaluate(() => window.ext.restoreContext());
    await fallback.waitFor({ state: "hidden" });
    console.log("context restored");
    console.log("pass");
  } finally {
    await b.close();
  }
})();
