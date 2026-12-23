import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: process.env.CI ? undefined : "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 970 } });
  p.setDefaultTimeout(5000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await p.goto("http://127.0.0.1:8000");
  await p.locator("nav").getByText("Analytics").click();
  await p.locator(".terrain").waitFor({ timeout: 30000 });
  await p.waitForTimeout(700);
  console.log(await p.locator("figure").getAttribute("data-renderer"), errors);
  await p.screenshot({ path: "/tmp/wave.png" });
  assert.equal(
    await p.locator("figure").getAttribute("data-renderer"),
    "webgl2",
  );
  const first = p.locator(".terrain g").first();
  const pos = () => first.locator("circle").getAttribute("cx");
  const start = await pos();
  const b = await p.locator(".terrain").boundingBox();
  await p.mouse.move(b.x + 130, b.y + 75);
  await p.mouse.down();
  await p.mouse.move(b.x + 290, b.y + 140, { steps: 8 });
  await p.mouse.up();
  assert.notEqual(await pos(), start);
  assert.equal(await p.locator(".dialog").count(), 0);
  await p.getByTitle("Reset view").click();
  assert.equal(await pos(), start);
  const slider = p.getByRole("slider");
  if (await slider.isEnabled()) {
    await slider.press("Home");
    await p.getByText("Go live", { exact: false }).click();
    assert.equal(await slider.inputValue(), await slider.getAttribute("max"));
  }
  await p.getByTitle("Expand plot").click();
  await p.getByTitle("Collapse plot").click();
  await first.click();
  await p.locator(".dialog").waitFor();
  await p.keyboard.press("Escape");
  await p.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === "webgl2" ? null : get.call(this, type, ...args);
    };
  });
  await p.reload();
  await p.locator("nav").getByText("Analytics").click();
  await p.locator("figure[data-renderer=svg]").waitFor();
  await p.locator(".terrain g").first().click();
  await p.locator(".dialog").waitFor();
  assert.deepEqual(errors, []);
  console.log("Terrain PASS");
} finally {
  await browser.close();
}
