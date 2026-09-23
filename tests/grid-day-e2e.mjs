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
ok(await onScreen("[data-grid-day]"), "it starts on screen");
const restingTabs = await page.locator("[data-day-bar]").boundingBox();
await page.mouse.wheel(0, 900);
await page.waitForTimeout(600);
const pinnedTabs = await page.locator("[data-day-bar]").boundingBox();
ok(pinnedTabs.y < restingTabs.y,
   "the day row has moved up the page — it pinned rather than scrolling off");
ok(await onScreen("[data-day-bar]"), "so it is still reachable");
ok(await onScreen("[data-grid-day]"), "and the corner day is still in view");
ok((await page.locator("[data-grid-day]").innerText()) === day,
   "and still says the same day");

console.log("— And the tabs come with it, so the day can still be changed —");
{
  const bar = await page.locator("[data-day-bar]").boundingBox();
  ok(bar && bar.y >= 0 && bar.y < 60,
     `the day row is pinned near the top (y=${Math.round(bar?.y ?? -1)})`);
  const head = await page.locator("[data-grid-day]").boundingBox();
  ok(head.y >= bar.y + bar.height - 1,
     `the grid header clears it rather than hiding under it (${Math.round(head.y)} vs ${Math.round(bar.y + bar.height)})`);
  // The real test: switch day without scrolling back up.
  const before = await page.locator("[data-grid-day]").innerText();
  await page.locator("[data-day-bar] button", { hasText: /^Tuesday$/ }).click();
  await page.waitForTimeout(500);
  ok((await page.locator("[data-grid-day]").innerText()) === "Tuesday",
     `the day changed from the pinned row (${before} → Tuesday)`);
  const still = await page.evaluate(() => window.scrollY);
  ok(still > 200, `without jumping back to the top (scrollY ${Math.round(still)})`);
  ok(await onScreen("[data-grid-day]"), "and the grid header is still in view");
}

console.log("— The editor bar stacks above both, never over them —");
{
  await page.locator("table td").nth(12).click();
  await page.waitForTimeout(600);
  const editor = await page.locator(".sticky.top-0.z-40").first().boundingBox();
  if (editor) {
    const bar = await page.locator("[data-day-bar]").boundingBox();
    ok(bar.y >= editor.y + editor.height - 1,
       `the day row sits below the editor bar (${Math.round(bar.y)} vs ${Math.round(editor.y + editor.height)})`);
    const head = await page.locator("[data-grid-day]").boundingBox();
    ok(head.y >= bar.y + bar.height - 1, "and the grid header below that");
  } else {
    ok(true, "no editor bar open on this click — nothing to stack");
  }
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
}

console.log("— It fits the 80px corner —");
const box = await page.locator("[data-grid-day]").boundingBox();
ok(box.width <= 80, `${Math.round(box.width)}px of 80`);

console.log("— Switching day switches the label —");
await page.mouse.wheel(0, -1200);
await page.waitForTimeout(400);
await page.locator("[data-day-bar] button", { hasText: /^Friday$/ }).click();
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
