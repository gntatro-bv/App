import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
const BASE = "http://localhost:4403/App/";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ FAIL: " + m); } };

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" });
const ctx = await browser.newContext({ viewport: { width: 1200, height: 950 } });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR:", e.message));
await page.addInitScript(() => sessionStorage.setItem("teacher-lock-skipped", "1"));

console.log("— It is reached from the Data Tracker —");
await page.goto(`${BASE}?demo=1#/data`);
await page.waitForTimeout(1400);
ok(await page.locator("[data-nav-assessed]").count() === 1, "there is a link to it");
await page.locator("[data-nav-assessed]").click();
await page.waitForTimeout(900);
ok(/How often goals are assessed/.test(await page.locator("h1").innerText()),
   "and it opens the report");

console.log("— It starts on the whole group —");
const allBox = page.locator("[data-pick-all]");
ok(await allBox.isChecked(), "the All box is ticked");
const picks = await page.locator("[data-pick]").count();
ok(picks > 1, `with every child ticked (${picks})`);
const rowsAll = await page.locator("[data-row]").count();
ok(rowsAll > 0, `and every goal listed (${rowsAll})`);

console.log("— The summary counts what matters —");
const sum = await page.locator("[data-summary]").innerText();
ok(/\d+ goals/.test(sum) && /\d+ scores/.test(sum), `goals and scores (${sum.replace(/\n/g, " · ")})`);
ok(/never assessed/.test(sum), "goals nobody has touched are called out");
ok(/untouched 2\+ weeks/.test(sum), "and ones that stalled");

console.log("— Ticking children narrows it —");
await allBox.uncheck();
await page.waitForTimeout(400);
ok(await page.locator("[data-row]").count() === 0, "unticking All empties the report");
ok(/Tick a child/.test(await page.locator("body").innerText()),
   "and it says what to do rather than looking broken");
const firstKid = await page.locator("[data-pick]").first().getAttribute("data-pick");
await page.locator(`[data-pick="${firstKid}"]`).check();
await page.waitForTimeout(500);
const oneKid = await page.locator("[data-row]").count();
ok(oneKid > 0 && oneKid < rowsAll, `one child shows only their goals (${oneKid} of ${rowsAll})`);
ok(!(await allBox.isChecked()), "and All is no longer ticked");
ok(await allBox.evaluate((el) => el.indeterminate),
   "it shows as partly selected rather than simply off");

console.log("— One list per child, or the group together —");
await allBox.check();
await page.waitForTimeout(500);
ok(await page.locator("h2").count() > 1, "per child, each gets their own heading");
await page.locator('[data-report-mode="group"]').click();
await page.waitForTimeout(500);
ok(await page.locator("h2").count() === 0, "together, there are no per-child headings");
ok(/Child/.test(await page.locator("thead").first().innerText()),
   "and the table names whose goal each row is");
const times = await page.locator("[data-times]").allInnerTexts();
const nums = times.map(Number);
ok(nums.every((n, i) => i === 0 || nums[i - 1] <= n),
   "with the least-assessed first, which is what the report is for");

console.log("— A goal never assessed reads as never —");
await page.locator('[data-report-mode="student"]').click();
await page.waitForTimeout(500);
const body = await page.locator("body").innerText();
ok(/never/.test(body) || /0\b/.test(body), "zero is shown, not hidden");
ok(/—/.test(body), "and a rate that cannot be computed is a dash, not a made-up number");

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
