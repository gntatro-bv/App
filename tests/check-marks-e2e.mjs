import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
const BASE = "http://localhost:4403/App/";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ FAIL: " + m); } };

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" });
const ctx = await browser.newContext({ viewport: { width: 1200, height: 1000 } });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR:", e.message));
// Not the demo: opening a demo link deliberately resets its classroom,
// which would wipe the ticks this suite is about.
await page.addInitScript(() => sessionStorage.setItem("teacher-lock-skipped", "1"));

/** A real reload — goto with the same URL only moves the hash, so the
 *  page would never remount and mount-time work would never run. */
const open = async () => {
  await page.goto(`${BASE}#/schedule/check`);
  await page.reload();
  await page.waitForTimeout(1400);
};
const rows = () => page.locator("[data-finding]").count();
const store = () => page.evaluate(() =>
  JSON.parse(localStorage.getItem("lesson-plan-app") ?? '{"state":{}}').state);

console.log("— The list starts whole —");
await open();
const first = await rows();
ok(first > 3, `there are ${first} findings to work through`);
ok(await page.locator("[data-marked-off]").count() === 0, "nothing is marked off yet");
ok(await page.locator("[data-new-check]").count() === 0,
   "and there is no 'fresh check' button until there is something to bring back");

console.log("— Marking one off takes it out of the list —");
const id = await page.locator("[data-mark-off]").first().getAttribute("data-mark-off");
const title = await page.locator(`[data-finding="${id}"] .font-semibold`).first().innerText();
await page.locator(`[data-mark-off="${id}"]`).click();
await page.waitForTimeout(400);
ok(await rows() === first - 1, `one fewer on the list (${first} → ${await rows()})`);
ok(await page.locator(`[data-finding="${id}"]`).count() === 0, `"${title}" is gone`);
ok((await page.locator("[data-marked-off]").innerText()).includes(title),
   "and is listed as marked off today");

console.log("— It stays gone across a reload —");
await open();
ok(await rows() === first - 1, "still hidden after coming back to the page");
ok(await page.locator(`[data-unmark="${id}"]`).count() === 1, "still shown as marked off");

console.log("— Marking off is not fixing: the problem is still there —");
const marks = await store();
ok(Object.keys(marks.checkDismissals).length === 1, "the tick was recorded, not the fix");
ok(!!marks.checkDismissals[id].match(/^\d{4}-\d{2}-\d{2}$/),
   `stamped with the date it was ticked (${marks.checkDismissals[id]})`);

console.log("— The toolbar stops nagging about it too —");
await page.goto(`${BASE}#/schedule`);
await page.waitForTimeout(1400);
const badge = await page.locator("[data-check-link]").innerText();
await page.evaluate(() => {
  const s = JSON.parse(localStorage.getItem("lesson-plan-app"));
  s.state.checkDismissals = {};
  localStorage.setItem("lesson-plan-app", JSON.stringify(s));
});
await page.reload();
await page.waitForTimeout(1400);
const badgeAll = await page.locator("[data-check-link]").innerText();
const n = (t) => Number(t.match(/\((\d+)\)/)?.[1] ?? 0);
ok(n(badgeAll) >= n(badge), `the badge counts what is left, not what was seen (${badge} vs ${badgeAll})`);

console.log("— Putting one back —");
await open();
await page.locator("[data-mark-off]").first().click();
await page.waitForTimeout(300);
await page.locator("[data-mark-off]").first().click();
await page.waitForTimeout(300);
const two = await rows();
ok(await page.locator("[data-unmark]").count() === 2, "two marked off");
await page.locator("[data-unmark]").first().click();
await page.waitForTimeout(400);
ok(await rows() === two + 1, "clicking one puts it back on the list");
ok(await page.locator("[data-unmark]").count() === 1, "and off the marked-off row");

console.log("— A fresh check brings everything back —");
await page.locator("[data-new-check]").click();
await page.waitForTimeout(400);
ok(await rows() === first, `the whole list is back (${first})`);
ok(await page.locator("[data-marked-off]").count() === 0, "and nothing is marked off");
ok(Object.keys((await store()).checkDismissals).length === 0, "the ticks are cleared");

console.log("— Yesterday's ticks do not carry over —");
await page.evaluate(() => {
  const s = JSON.parse(localStorage.getItem("lesson-plan-app"));
  const ids = Object.keys(s.state.checkDismissals ?? {});
  s.state.checkDismissals = { "minutes:avery": "2020-01-01" };
  localStorage.setItem("lesson-plan-app", JSON.stringify(s));
});
await open();
ok(await rows() === first, "a tick from another day hides nothing");
ok(Object.keys((await store()).checkDismissals).length === 0,
   "and is pruned away rather than lingering");

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
