import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: process.env.CI ? undefined : "chrome",
});
try {
  const p = await browser.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.route("**/api/regional*", (r) =>
    r.fulfill({
      json: {
        id: "test",
        t: Date.now() / 1000,
        readings: { India: { city: "Mumbai", code: 302, ms: 128 } },
      },
    }),
  );
  await p.goto("http://127.0.0.1:8000");
  await p.locator(".deck").waitFor();
  const click = (name) => p.locator("nav").getByText(name).click();
  for (const width of [1440, 820, 390, 340]) {
    let anchor;
    await p.setViewportSize({ width, height: 900 });
    for (const name of ["Overview", "Analytics", "Regions", "Incidents"]) {
      await click(name);
      if (width === 1440 && name === "Analytics") {
        await p.locator(".morphGhost[inert] canvas").waitFor({
          state: "attached",
          timeout: 1500,
        });
      }
      await p.waitForTimeout(700);
      assert.equal(await p.locator(".morphGhost").count(), 0);
      const info = await p.evaluate(() => {
        const rect = (s) => document.querySelector(s).getBoundingClientRect();
        return [
          rect(".console").top,
          rect(".console").height,
          rect("nav button").height,
          document.documentElement.scrollWidth,
          rect(".title .primary").height,
        ].map(Math.round);
      });
      console.log(width, name, info.join(","));
      anchor ??= info[0];
      assert.equal(info[0], anchor);
      assert(info[2] >= 44);
      assert(
        await p.evaluate(
          () =>
            document.documentElement.scrollWidth <=
            document.documentElement.clientWidth,
        ),
      );
      assert.equal(await p.locator(".pagePanel").count(), 1);
      assert.equal(
        await p.locator(".pagePanel").getAttribute("aria-label"),
        name,
      );
      assert.equal(await p.locator("nav [aria-current=page]").count(), 1);
      if (width === 390 || width === 1440)
        await p.screenshot({ path: "/tmp/nav" + width + name + ".png" });
    }
  }
  await p.setViewportSize({ width: 1440, height: 920 });
  for (const name of [
    "Analytics",
    "Overview",
    "Incidents",
    "Regions",
    "Overview",
  ]) {
    await p.locator("nav").getByText(name).dispatchEvent("click");
    await p.waitForTimeout(65);
  }
  await p.waitForTimeout(700);
  assert.equal(await p.locator(".pagePanel").count(), 1);
  assert.equal(
    await p.locator(".pagePanel").getAttribute("aria-label"),
    "Overview",
  );
  assert.equal(await p.locator(".morphGhost").count(), 0);
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.reload();
  await p.locator(".deck").waitFor();
  await p.locator("nav").getByText("Analytics").press("Enter");
  await p.waitForTimeout(90);
  assert.equal(await p.locator(".morphGhost").count(), 0);
  assert.equal(await p.locator(".pagePanel").count(), 1);
  assert.equal(
    await p.locator(".pagePanel").getAttribute("aria-label"),
    "Analytics",
  );
  assert.equal(
    await p
      .locator(".pagePanel")
      .evaluate((el) => getComputedStyle(el).opacity),
    "1",
  );
  assert.deepEqual(errors, []);
  console.log("Navigation PASS");
} finally {
  await browser.close();
}
