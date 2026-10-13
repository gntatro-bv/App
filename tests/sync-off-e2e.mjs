import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
import { TEST_KEYS, fakeSupabase } from "./fakesupa.mjs";

/**
 * The off switch: while it is on, not one request leaves the laptop —
 * not the two-minute pull, not the backup, not a schedule edit, not the
 * Push button — and it survives a reload. Turning it back on resumes.
 */
const BASE = "http://localhost:4403/App/";
const HOST = "https://fake.supabase.co";
const ROOM = "11111111-2222-4333-8444-555555555555";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ FAIL: " + m); } };

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" });
const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
fakeSupabase(ctx, { host: HOST });
let calls = 0;
ctx.on("request", (r) => { if (r.url().startsWith(HOST)) calls++; });

const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR:", e.message));
page.on("dialog", (d) => d.accept());
await page.addInitScript(([host, room, keys]) => {
  sessionStorage.setItem("teacher-lock-skipped", "1");
  if (sessionStorage.getItem("seeded")) return;
  sessionStorage.setItem("seeded", "1");
  localStorage.setItem("lesson-plan-app", JSON.stringify({
    version: 18,
    state: { syncConfig: { url: host, anonKey: "anon", roomId: room, pin: "1234", ...keys } },
  }));
}, [HOST, ROOM, TEST_KEYS]);

const openSync = async () => {
  if ((await page.locator("[data-sync-off-button], [data-sync-off]").count()) === 0) {
    await page.locator("summary, button", { hasText: "Para sync" }).first().click();
    await page.waitForTimeout(500);
  }
};
const store = () => page.evaluate(() => JSON.parse(localStorage.getItem("lesson-plan-app")).state);

console.log("— Sync is on to begin with —");
await page.goto(`${BASE}#/data`);
await page.waitForTimeout(2500);
ok(calls > 0, `the app talks to the cloud (${calls} requests)`);

console.log("— Turned off, nothing leaves the laptop —");
await openSync();
await page.locator("[data-sync-off-button]").click();
await page.waitForTimeout(500);
ok((await store()).syncPaused === true, "the switch is saved");
ok(await page.locator("[data-sync-off]").count() === 1, "the panel says sync is off");
ok(await page.locator("button", { hasText: "Copy para link" }).count() === 0, "and offers no sync actions");
const before = calls;
await page.evaluate(() => window.dispatchEvent(new Event("focus"))); // the pull runs on focus
await page.goto(`${BASE}#/schedule`);
await page.waitForTimeout(1000);
await page.getByRole("button", { name: /Push schedule/ }).click();
await page.waitForTimeout(800);
ok(/turned off/i.test(await page.locator("body").innerText()), "Push says sync is off");
await page.waitForTimeout(7000); // past the schedule sender's wait
ok(calls === before, `no request was made (${calls - before})`);

console.log("— It stays off after a reload —");
await page.reload();
await page.waitForTimeout(3000);
ok(calls === before, `still none after reloading (${calls - before})`);

console.log("— Turned back on, it resumes —");
await page.goto(`${BASE}#/data`);
await page.waitForTimeout(800);
await openSync();
await page.locator("[data-sync-on]").click();
await page.waitForTimeout(2500);
ok((await store()).syncPaused === false, "the switch is saved off");
ok(calls > before, `requests resume (${calls - before})`);

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
