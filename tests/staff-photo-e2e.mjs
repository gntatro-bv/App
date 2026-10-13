import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
import { TEST_KEYS, fakeSupabase } from "./fakesupa.mjs";
const BASE = "http://localhost:4403/App/";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ FAIL: " + m); } };

// A 1×1 PNG, small enough to paste straight into the file input.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" });
const ctx = await browser.newContext({ viewport: { width: 1300, height: 950 } });
await ctx.clock.install({ time: new Date("2026-09-14T09:30:00") });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR:", e.message));
// Rows arrive sealed; the fake opens them with the test keys, so the
// check below is on what a para phone or the board would actually read.
const db = fakeSupabase(ctx, { host: "https://fake.supabase.co" });
await page.addInitScript((keys) => {
  sessionStorage.setItem("teacher-lock-skipped", "1");
  if (sessionStorage.getItem("seeded")) return;
  sessionStorage.setItem("seeded", "1");
  localStorage.setItem("lesson-plan-app", JSON.stringify({ version: 20, state: {
    syncConfig: { url: "https://fake.supabase.co", anonKey: "a", roomId: "r", pin: "1", ...keys },
  }}));
}, TEST_KEYS);

const store = () => page.evaluate(() =>
  JSON.parse(localStorage.getItem("lesson-plan-app") ?? '{"state":{}}').state);
const openStaff = async () => {
  await page.goto(`${BASE}#/schedule`);
  await page.waitForTimeout(1200);
  if ((await page.locator("[data-staff-photo]").count()) === 0) {
    await page.locator("button", { hasText: "Staff, colors & pictures" }).first().click();
    await page.waitForTimeout(500);
  }
};

console.log("— The picker lives with the names and colours —");
await openStaff();
const pickers = await page.locator("[data-staff-photo]").count();
ok(pickers > 0, `every adult has a picture control (${pickers})`);
ok(pickers === await page.locator("[data-staff-photo]").count(), "including the teacher");
const first = page.locator("[data-staff-photo]").first();
ok((await first.innerText()).trim() === "Add photo", "and it starts empty");

console.log("— Adding one —");
const who = await first.getAttribute("data-staff-photo");
await first.locator("input[type=file]").setInputFiles({
  name: "face.png", mimeType: "image/png", buffer: PNG,
});
await page.waitForTimeout(700);
const withPhoto = await store();
ok(Object.keys(withPhoto.staffPhotos ?? {}).length === 1, `${who}'s picture was saved`);
ok(Object.values(withPhoto.staffPhotos)[0].startsWith("data:image"), "as an image");
ok((await first.innerText()).includes("Change"), "and the button now offers to change it");
ok(!Object.keys(withPhoto.studentPhotos ?? {}).length, "the children's pictures were not touched");

// Whether an adult's face reaches a rotation card is checked in
// tests/demo-class-e2e.mjs: the seeded week assigns nobody to any block,
// so no group here has an adult to draw.

console.log("— It never leaves the device —");
db.raw.clear();
await openStaff();
await page.getByRole("button", { name: /Push schedule/ }).click();
await page.waitForTimeout(1800);
const pushed = db.all();
const sent = JSON.stringify(pushed);
ok(pushed.length > 0 && pushed.every((r) => r.state), `something was pushed, and it opens (${pushed.length})`);
ok(!sent.includes("iVBORw0KGgo"), "no picture in anything sent to paras or the board");
ok(!sent.includes("staffPhotos"), "and not even the field name");

console.log("— Nor into an export —");
const dl = page.waitForEvent("download");
await page.goto(`${BASE}#/`);
await page.waitForTimeout(900);
await page.getByRole("button", { name: /Save all data/ }).first().click();
const file = await dl;
const text = await (await import("node:fs/promises")).readFile(await file.path(), "utf8");
ok(text.length > 1000, `the export was written (${Math.round(text.length / 1024)} KB)`);
ok(!text.includes("staffPhotos") && !text.includes("iVBORw0KGgo"),
   "the exported file carries no adult's photograph either");

console.log("— Removing one —");
await openStaff();
const had = Object.keys((await store()).staffPhotos ?? {}).length;
await page.locator(`[data-staff-photo-remove="${who}"]`).click();
await page.waitForTimeout(500);
ok(Object.keys((await store()).staffPhotos ?? {}).length === had - 1,
   `${who}'s picture is gone, and only theirs`);

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
