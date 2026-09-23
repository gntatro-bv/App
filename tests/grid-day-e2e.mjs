import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
const BASE = "http://localhost:4403/App/";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ FAIL: " + m); } };

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" });
// Short enough that the grid must be scrolled, as it is on a laptop.
const ctx = await browser.newContext({ viewport: { width: 1400, height: 700 } });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR:", e.message));

const onScreen = async (sel) => {
  const box = await page.locator(sel).boundingBox();
  if (!box) return false;
  const h = page.viewportSize().height;
  return box.y >= 0 && box.y + box.height <= h;
};

await page.goto(`${BASE}?demo=1#/schedule`);
await page.waitForTimeout(1600);

console.log("— The day is in the corner, before scrolling —");
ok(await page.locator("[data-grid-day]").count() === 1, "the corner cell names the day");
const day = await page.locator("[data-grid-day]").innerText();
ok(/^(Monday|Tuesday|Wednesday|Thursday|Friday)$/.test(day),
   `spelled out on the default week (${day})`);
ok(/Time/.test(await page.locator("[data-grid-day]").locator("..").innerText()),
   "and the column is still labelled Time");

console.log("— And it stays there once the tabs have gone —");
const tabs = page.locator("button", { hasText: /^Monday$/ }).first();
ok(await onScreen("[data-grid-day]"), "it starts on screen");
await page.mouse.wheel(0, 900);
await page.waitForTimeout(600);
const tabBox = await tabs.boundingBox();
ok(!tabBox || tabBox.y < 0, "the day tabs have scrolled away");
ok(await onScreen("[data-grid-day]"), "the corner day has not");
ok((await page.locator("[data-grid-day]").innerText()) === day,
   "and still says the same day");

console.log("— It fits the 80px corner —");
const box = await page.locator("[data-grid-day]").boundingBox();
ok(box.width <= 80, `${Math.round(box.width)}px of 80`);

console.log("— Switching day switches the label —");
await page.mouse.wheel(0, -900);
await page.waitForTimeout(400);
await page.locator("button", { hasText: /^Friday$/ }).first().click();
await page.waitForTimeout(500);
ok((await page.locator("[data-grid-day]").innerText()) === "Friday",
   "the corner follows the tabs");

console.log("— On a specific date it shows the date too —");
await page.locator("button", { hasText: /^Specific date$/ }).first().click();
await page.waitForTimeout(600);
const picker = page.locator('input[type="date"]').first();
if (await picker.count()) {
  await picker.fill("2026-09-21");
  await page.waitForTimeout(700);
  const d = await page.locator("[data-grid-day]").innerText();
  ok(d.length <= 3, `the weekday is abbreviated to make room (${d})`);
  ok(await page.locator("[data-grid-date]").count() === 1, "and the date is under it");
  const dateText = await page.locator("[data-grid-date]").innerText();
  ok(/Sep\s*21/.test(dateText), `showing which date is being edited (${dateText})`);
  const both = await page.locator("[data-grid-day]").locator("..").boundingBox();
  ok(both.width <= 90, `the two lines still fit the corner (${Math.round(both.width)}px)`);
  await page.mouse.wheel(0, 900);
  await page.waitForTimeout(500);
  ok(await onScreen("[data-grid-date]"), "and both stay pinned when scrolled");
} else {
  ok(false, "expected a date picker on the Specific date tab");
}

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
