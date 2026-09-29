import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
const BASE = "http://localhost:4403/App/";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ FAIL: " + m); } };

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" });
const ctx = await browser.newContext({ viewport: { width: 1100, height: 950 } });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR:", e.message));
await page.addInitScript(() => sessionStorage.setItem("teacher-lock-skipped", "1"));

console.log("— It opens from the Data Tracker —");
await page.goto(`${BASE}?demo=1#/data`);
await page.waitForTimeout(1600);
await page.locator('a[href^="#/report/"]').first().click();
await page.waitForTimeout(1200);
ok(/Progress Update/.test(await page.locator("h1").innerText()), "the parent report opens");
const sections = await page.locator("[data-goal-section]").count();
ok(sections > 0, `with a section per goal (${sections})`);

console.log("— It does not count the practice —");
const body = await page.locator("body").innerText();
ok(!/counted trials/.test(body), "no running total of trials");
ok(!/practiced this \d+ time/.test(body), "and no count of how many times a goal was practised");
ok(!/\bTimed \d+ time/.test(body), "not on the timed goals either");

console.log("— The graph comes first, then the number —");
const order = await page.locator("[data-goal-section]").first().evaluate((el) => {
  const kids = [...el.querySelectorAll("[data-goal-chart], [data-goal-summary]")];
  return kids.map((k) => (k.hasAttribute("data-goal-chart") ? "chart" : "summary"));
});
ok(order.join(",") === "chart,summary", `the chart is above the summary line (${order.join(" then ")})`);

console.log("— And the number is the last five —");
const summary = await page.locator("[data-goal-summary]").first().innerText();
ok(/average of the last 5/.test(summary), `it says so in words (${summary.replace(/\n/g, " ")})`);
ok(/Latest:/.test(summary), "the latest score is still there");

// Prove the arithmetic: read the plotted points back off the chart's
// own label set and average the last five by hand.
const check = await page.locator("[data-goal-section]").first().evaluate((el) => {
  const titles = [...el.querySelectorAll("[data-goal-chart] title")].map((t) => t.textContent);
  const shown = el.querySelector("[data-goal-avg]").textContent;
  return { titles, shown };
});
if (check.titles.length >= 5) {
  const nums = check.titles.map((t) => Number((t.match(/([\d.]+)\s*%?\s*$/) ?? [])[1]));
  const last5 = nums.slice(-5);
  const want = Math.round((last5.reduce((a, b) => a + b, 0) / last5.length) * 10) / 10;
  const got = Number(check.shown.replace(/[^\d.]/g, ""));
  ok(Math.abs(want - got) < 0.05, `it is the mean of the last five plotted points (${got} vs ${want})`);
  const all = Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 10) / 10;
  ok(nums.length > 5, `and there are more points than that to prove it is not the lot (${nums.length})`);
  if (Math.abs(all - want) > 0.05)
    ok(Math.abs(got - all) > 0.04, `it differs from the average of everything (${all})`);
  else ok(true, "(the two happen to coincide on this goal)");
} else {
  ok(false, "expected a demo goal with more than five scores");
}

console.log("— A short run is described honestly —");
const labels = await page.locator("[data-goal-summary]").allInnerTexts();
ok(labels.every((t) => /average so far|average of the last \d/.test(t)),
   "every goal says which average it is showing");
ok(!labels.some((t) => /average of the last [67890]/.test(t)),
   "and never claims more than five");

console.log("— The teacher's own title is not invented —");
ok(!/Ms\. Mr\./.test(body), "no 'Ms. Mr. Rivera'");
ok(/Mr\. Rivera's class/.test(body), "the name is printed as it is stored in the staff list");

console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
