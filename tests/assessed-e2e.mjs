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

console.log("— It is scoped to a period —");
ok(await page.locator("[data-period]").count() === 1, "there is a period picker");
const opts = await page.locator("[data-period] option").allInnerTexts();
ok(opts.some((o) => /^Quarter/.test(o)), `quarters are offered (${opts.length} periods)`);
ok(opts.includes("This school year"), "so is the whole year");
ok(opts.some((o) => /Last 30 days/.test(o)), "and a rolling window");
const opened = await page.locator("[data-period]").inputValue();
const openedLabel = await page.locator(`[data-period] option[value="${opened}"]`).innerText();
ok(/Quarter|school year/.test(openedLabel), `it opens on the current period (${openedLabel})`);
ok(/\w+, \w+ \d+/.test(await page.locator("[data-period-range]").innerText()),
   `naming the dates it covers (${await page.locator("[data-period-range]").innerText()})`);

console.log("— Changing the period changes the numbers —");
const scoresOf = async () =>
  Number((await page.locator("[data-summary]").innerText()).match(/(\d+) scores/)[1]);
const yearId = await page.locator('[data-period] option').evaluateAll((os) =>
  os.find((o) => o.textContent.trim() === "This school year")?.value,
);
const wide = await (async () => {
  await page.locator("[data-period]").selectOption(yearId);
  await page.waitForTimeout(600);
  return scoresOf();
})();
const d30 = await page.locator('[data-period] option').evaluateAll((os) =>
  os.find((o) => o.textContent.trim() === "Last 30 days")?.value,
);
await page.locator("[data-period]").selectOption(d30);
await page.waitForTimeout(600);
const narrow = await scoresOf();
ok(narrow < wide, `a 30-day window counts fewer scores than the year (${narrow} vs ${wide})`);
ok(narrow > 0, "but not none");
const rate30 = await page.locator("[data-per-week]").first().innerText();
await page.locator("[data-period]").selectOption(yearId);
await page.waitForTimeout(600);
const rateYear = await page.locator("[data-per-week]").first().innerText();
ok(rate30 !== rateYear,
   `and the rate is against the window, not the data (${rate30}/wk vs ${rateYear}/wk)`);

console.log("— A goal worked on earlier is not called 'never' —");
{
  // A window before the demo data starts: everything has scores, none
  // of them here.
  const q = await page.locator('[data-period] option').evaluateAll((os) =>
    os.map((o) => ({ v: o.value, t: o.textContent.trim() })),
  );
  const last = q[q.findIndex((x) => x.t === "This school year") - 1];
  if (last) {
    await page.locator("[data-period]").selectOption(last.v);
    await page.waitForTimeout(700);
    const body = await page.locator("body").innerText();
    ok(!/never assessed/.test(body), "the summary no longer says 'never assessed'");
    ok(/not assessed/.test(body), "it says 'not assessed' — of this period");
  } else ok(false, "expected a period before the school year");
}
await page.locator("[data-period]").selectOption(yearId);
await page.waitForTimeout(600);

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
ok(/not assessed/.test(sum), "goals nobody has touched in the period are called out");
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

console.log("— A goal with nothing in the window reads as zero, not as a dash —");
await page.locator('[data-report-mode="student"]').click();
await page.waitForTimeout(500);
// The last quarter of the demo's year is still ahead, so nothing can
// have been scored in it — the cleanest "empty window" there is.
const early = await page.locator('[data-period] option').evaluateAll((os) => {
  const qs = os
    .map((o) => ({ v: o.value, t: o.textContent.trim() }))
    .filter((x) => /^Quarter/.test(x.t));
  return qs[qs.length - 1];
});
await page.locator("[data-period]").selectOption(early.v);
await page.waitForTimeout(700);
const rates = await page.locator("[data-per-week]").allInnerTexts();
ok(rates.length > 0, `there are still rows (${rates.length}) — empty goals are shown, not hidden`);
ok(rates.every((r) => r.trim() === "0"),
   "and every rate is a plain 0, because the window supplies the denominator");
ok(!/never assessed/.test(await page.locator("body").innerText()),
   "nothing claims the goal was never assessed when it simply was not assessed then");

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
