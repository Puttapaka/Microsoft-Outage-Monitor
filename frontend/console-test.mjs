import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: process.env.CI ? undefined : "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  p.setDefaultTimeout(6000);
  const errors = [];
  p.on("pageerror", (e) => {
    console.log(e);
    errors.push(e);
  });
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text());
  });
  // Browser-only fixtures keep the running monitor and real alerts intact.
  let status,
    now = Math.floor(Date.now() / 1000);
  await p.route("**/api/status*", async (route) => {
    const res = await route.fetch();
    const data = await res.json();
    status = data;
    data.lastReports = { USA: now - 250, UK: now };
    data.regions = {
      UK: Object.fromEntries(
        data.items.map((i) => [i.name, { code: 200, ms: 105 }]),
      ),
    };
    data.items.forEach((i) => {
      i.t = now;
      i.state = "Up";
    });
    await route.fulfill({ json: data });
  });
  await p.goto("http://127.0.0.1:8000");
  const nav = (t) => p.locator("nav").getByText(t).click();
  const snap = async (name) => {
    await p.waitForTimeout(1200);
    await p.screenshot({ path: "/tmp/deck-" + name + ".png" });
  };
  await p.locator(".keycaps button").first().waitFor();
  await snap("initial");
  assert.equal(await p.locator(".flat").count(), 0);
  // Hover right at the moving cap's bottom edge, then sweep across all keys.
  const keys = p.locator(".keycaps button");
  const oneDrive = keys.nth(5);
  const edge = await oneDrive.boundingBox();
  await oneDrive.evaluate((el) => {
    el.dataset.exits = "0";
    el.addEventListener(
      "pointerleave",
      () => (el.dataset.exits = String(Number(el.dataset.exits) + 1)),
    );
  });
  const rightLabel = keys.nth(9).locator("svg");
  const before = await rightLabel.boundingBox();
  await p.mouse.move(edge.x + edge.width / 2, edge.y + edge.height - 2);
  await p.waitForTimeout(90);
  assert.deepEqual(await rightLabel.boundingBox(), before);
  await p.screenshot({ path: "/tmp/deck-hover.png" });
  await p.waitForTimeout(500);
  assert.equal(await oneDrive.getAttribute("data-exits"), "0");
  assert.deepEqual(await oneDrive.boundingBox(), edge);
  assert.match(await p.locator(".legend").innerText(), /onedrive/i);
  for (let i = 0; i < 10; i++) await keys.nth(i).hover();
  await p.mouse.move(0, 0);
  await p.waitForTimeout(550);
  assert.match(await p.locator(".legend").innerText(), /select a service/i);
  await p.locator(".keycaps button").first().click();
  await p.locator(".dialog").waitFor();
  await p.keyboard.press("Escape");
  await p.route("**/api/regional*", (r) =>
    r.fulfill({
      json: {
        id: "fixture",
        t: now,
        readings: {
          India: { city: "Mumbai", code: 302, ms: 128 },
          USA: { city: "Boston", code: 503, ms: 193 },
        },
      },
    }),
  );
  await nav("Regions");
  await p.locator(".countries").getByText("India").click();
  await p.locator(".sampleDetail").getByText("Mumbai").waitFor();
  await p.locator(".countries").getByText("128 ms").waitFor();
  await p.locator(".keycaps button").nth(1).click();
  await p.locator(".world h2").getByText("Outlook").waitFor();
  await p.locator("summary").first().click();
  assert.equal(await p.getByText(/Offline/).count(), 0);
  await p.locator(".countries").getByText("USA").click();
  await p
    .locator(".sampleDetail")
    .getByText(/Server error/)
    .waitFor();
  await p.locator(".countries").getByText("UK").click();
  await p.locator(".compare").first().waitFor();
  await snap("region");
  await nav("Overview");
  let mode = "Down";
  await p.unroute("**/api/status*");
  await p.route("**/api/status*", async (route) => {
    const data = structuredClone(status);
    data.items.forEach((i) => {
      i.state = "Up";
      i.t = now;
    });
    data.incidents = [];
    const s = data.items[0];
    s.state = mode;
    s.detail = mode === "Up" ? "HTTP 200" : "HTTP 503";
    data.incidents = [
      {
        name: s.name,
        start: now - 88,
        state: "Down",
        detail: "HTTP 503",
        id: 123,
        end: mode === "Up" ? now : null,
      },
    ];
    await route.fulfill({ json: data });
  });
  await p.route("**/api/check", (r) => r.fulfill({ json: null }));
  await p.getByText("Check now").click();
  await p.locator(".console.down").waitFor();
  await snap("failure");
  await nav("Incidents");
  await p.locator(".console.down.short").waitFor();
  await snap("event");
  await p.route("**/api/incidents/123/checks", (r) =>
    r.fulfill({
      json: ["Up", "Down", "Down"].map((state, i) => ({
        t: now - 148 + 60 * i,
        samples: {
          Teams: {
            state,
            ms: 100,
            detail: state === "Up" ? "HTTP 200" : "HTTP 503",
          },
        },
      })),
    }),
  );
  await p.locator(".incident .replayLink").first().click();
  await p.locator(".replayStage").waitFor();
  await p.getByRole("slider", { name: "Recorded check" }).press("End");
  await p
    .locator('.replayStage [role="status"]')
    .getByText(/HTTP 503/)
    .waitFor();
  await snap("replay");
  await p.keyboard.press("Escape");
  mode = "Up";
  await p.getByText("Check now").click();
  await p.locator(".console.restored").waitFor();
  await snap("recovery");
  assert.deepEqual(errors, []);
  console.log("Console PASS");
} finally {
  await browser.close();
}
