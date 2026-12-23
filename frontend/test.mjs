import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: process.env.CI ? undefined : "chrome",
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1024 },
  });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (e) => {
    console.error(e);
    errors.push(e);
  });
  await page.goto("http://127.0.0.1:8000");
  const click = (t) => page.getByText(t, { exact: true }).first().click();
  await page.locator(".line b").first().waitFor();
  await page.locator(".deck").waitFor({ timeout: 30000 });
  await page.waitForTimeout(1400);
  await page.screenshot({ path: "/tmp/sentinel.png", fullPage: true });
  await click("Analytics");
  await page.locator(".relief g").first().focus();
  await page.keyboard.press("Enter");
  await page.locator(".dialog canvas").waitFor();
  await page.keyboard.press("Escape");
  await click("Overview");
  await page.getByTitle("Theme").click();
  await page.locator("#root>div:not(.light)").waitFor();
  await page.getByTitle("Theme").click();
  await page.locator(".light").waitFor();
  assert(
    await page
      .locator(".spark")
      .first()
      .evaluate((el) => el.getBoundingClientRect().width > 75),
  );

  await page.getByTitle("Command center").click();
  await page.locator(".wide").waitFor();
  await page.getByTitle("Command center").click();
  await click("Regions");
  await page.locator(".switch").click();
  await page.locator(".switch").click();
  await click("Overview");
  await page.getByPlaceholder("Search services").fill("Teams");
  assert.equal(await page.locator(".line b").count(), 1);
  await page.getByPlaceholder("Search services").fill("");
  await page.locator(".line b").first().click();
  await page.locator(".dialog canvas").waitFor();
  await page.keyboard.press("Escape");
  await page.getByTitle("Settings").click();
  await click("Save settings");
  await page.locator(".dialog").waitFor({ state: "hidden" });
  await page.getByTitle("Settings").click();
  await page.locator(".dialog").getByText("Simulate outage").click();
  await click("Start simulation");
  await click("End simulation");
  await page.locator(".warning").waitFor({ state: "hidden" });
  await click("Check now");
  await page
    .getByText("Check now", { exact: true })
    .waitFor({ timeout: 30000 });
  for (const width of [1440, 390, 340]) {
    await page.setViewportSize({ width, height: 844 });
    for (const text of ["Analytics", "Regions", "Incidents", "Overview"]) {
      await click(text);
      await page.waitForTimeout(350);
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        text + " overflow " + width,
      );
    }
    if (width === 390) await page.screenshot({ path: "/tmp/mobile.png" });
  }
  assert.equal(errors.length, 0);
  console.log("PASS");
} finally {
  await browser.close();
}
