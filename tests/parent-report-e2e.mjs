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

console.log("— The verdict is one of two things, and nothing softer —");
{
  const lines = await page.locator("[data-goal-summary]").allInnerTexts();
  const joined = lines.join(" ");
  ok(!/needs more practice/i.test(joined), "it no longer tells a parent to practise more");
  ok(!/holding steady/i.test(joined), "and it no longer says nothing at all");
  ok(!/moving up|needing more support|needing fewer/i.test(joined),
     "the old vocabulary is gone entirely");
  const verdicts = lines.filter((l) => /making progress/i.test(l));
  ok(verdicts.length > 0, `a verdict is given (${verdicts.length} of ${lines.length} goals)`);
  ok(
    verdicts.every((l) => /(^|·\s)Making progress|Not making progress/.test(l)),
    "and it is either 'Making progress' or 'Not making progress'",
  );
  ok(!/📈/.test(joined), "no emoji on a page that goes home");
}

console.log("— The teacher's own title is not invented —");
ok(!/Ms\. Mr\./.test(body), "no 'Ms. Mr. Rivera'");
ok(/Mr\. Rivera's class/.test(body), "the name is printed as it is stored in the staff list");

console.log("— A score now has something to be measured against —");
ok(await page.locator("[data-target-line]").count() > 0, "the goal line is drawn");
ok(/goal:/.test(summary), "and named in the summary line");
const targetGeom = await page.locator("[data-goal-section]").first().evaluate((el) => {
  const line = el.querySelector("[data-target-line] line");
  const dots = [...el.querySelectorAll("[data-goal-chart] circle")];
  const label = el.querySelector("[data-target-line] text").textContent;
  return { y: +line.getAttribute("y1"), ys: dots.map((d) => +d.getAttribute("cy")), label };
});
ok(/goal 80%/.test(targetGeom.label), `the line is labelled (${targetGeom.label})`);
// Geometry, not luck: the demo's scores may all sit under the goal,
// which is a fact about the child, not a bug. What must be true is
// that the line is drawn at the target's own height on the scale.
// PAD.t 8, inner height 92, target 80 of 100 → 8 + 92 - 73.6.
ok(Math.abs(targetGeom.y - 26.4) < 0.5,
   `it is drawn at the target's height on the scale (y=${targetGeom.y})`);
ok(targetGeom.ys.some((y) => y > targetGeom.y),
   "with the scores it is there to be compared against below it");

console.log("— The dots are placed by date, not by turn —");
const spacing = await page.locator("[data-goal-section]").first().evaluate((el) => {
  const dots = [...el.querySelectorAll("[data-goal-chart] circle")];
  const xs = dots.map((d) => +d.getAttribute("cx"));
  const gaps = xs.slice(1).map((x, i) => Math.round((x - xs[i]) * 100) / 100);
  const dates = dots.map((d) => d.querySelector("title").textContent.split(":")[0]);
  return { gaps, xs, dates, n: dots.length };
});
ok(new Set(spacing.gaps).size > 1,
   `the gaps between dots differ (${new Set(spacing.gaps).size} distinct widths across ${spacing.n} dots)`);
ok(spacing.xs.every((x, i) => i === 0 || x >= spacing.xs[i - 1]),
   "and they still run left to right in date order");
const axis = await page.locator("[data-goal-chart]").first().evaluate((el) => {
  const t = [...el.querySelectorAll("text")].map((x) => x.textContent);
  return t.slice(-2);
});
ok(axis.length === 2 && axis[0] !== axis[1],
   `the axis is labelled with the period's own dates (${axis.join(" – ")})`);

console.log("— Page two carries the child's name —");
const runner = await page.locator("[data-running-name]").first().innerText();
ok(/Ava|[A-Z][a-z]+/.test(runner) && /·/.test(runner),
   `a running header names the child and the period (${runner})`);
ok(/Prepared/.test(await page.locator("thead").first().innerText()),
   "and says when it was prepared");
const onScreen = await page.locator("[data-report] > thead").first().evaluate(
  (el) => getComputedStyle(el).display,
);
ok(onScreen === "none", "it is hidden on screen (it exists for the printer)");
// The bug this guards: the base rule was written after the media
// query, so the header was hidden on paper too. Every DOM assertion
// still passed; only a printed page showed it. Emulating print media
// is the cheap way to check what the printer will actually see.
await page.emulateMedia({ media: "print" });
const onPaper = await page.locator("[data-report] > thead").first().evaluate(
  (el) => getComputedStyle(el).display,
);
ok(onPaper === "table-header-group",
   `on paper it is a repeating table header, which is what puts the name on page two (${onPaper})`);
await page.emulateMedia({ media: "screen" });

console.log("— Everyone's reports in one run —");
await page.goto(`${BASE}?demo=1#/data`);
await page.waitForTimeout(1500);
ok(await page.locator("[data-nav-all-reports]").count() === 1, "there is a link to it");
await page.locator("[data-nav-all-reports]").click();
await page.waitForTimeout(1600);
const sheets = await page.locator("[data-report]").count();
ok(sheets > 1, `every child gets a sheet (${sheets})`);
const names = await page.locator("[data-running-name]").allInnerTexts();
ok(new Set(names.map((n) => n.split(" ·")[0])).size === sheets,
   "each with their own name in its running header");
ok(/Print \d+/.test(await page.locator("[data-all-print]").innerText()),
   "the print button says how many are going");

console.log("— And who is in the run is a choice —");
const firstName = names[0].split(" ·")[0];
await page.locator(`[data-all-pick="${firstName}"]`).uncheck();
await page.waitForTimeout(500);
ok(await page.locator("[data-report]").count() === sheets - 1, "unticking a child drops their sheet");
ok(await page.locator("[data-all-pick-all]").evaluate((el) => el.indeterminate),
   "and All shows as partly selected");
// It is indeterminate at this point, so a click means "all" first.
await page.locator("[data-all-pick-all]").click();
await page.waitForTimeout(400);
ok(await page.locator("[data-report]").count() === sheets,
   "clicking a partly-ticked All takes everyone back in");
await page.locator("[data-all-pick-all]").click();
await page.waitForTimeout(400);
ok(await page.locator("[data-report]").count() === 0, "clicking it again empties the run");
ok(await page.locator("[data-all-print]").isDisabled(), "and there is nothing to print");
await page.locator("[data-all-pick-all]").check();
await page.waitForTimeout(500);
ok(await page.locator("[data-report]").count() === sheets, "and ticking it brings them all");

console.log("— Each child starts on a fresh page —");
await page.emulateMedia({ media: "print" });
const breaks = await page.locator(".sheet").evaluateAll((els) =>
  els.slice(1).map((e) => getComputedStyle(e).breakBefore),
);
ok(breaks.length === sheets - 1 && breaks.every((b) => b === "page"),
   `every sheet after the first breaks to a new page (${[...new Set(breaks)].join()})`);
const headsOnPaper = await page.locator("[data-report] > thead").evaluateAll((els) =>
  els.map((e) => getComputedStyle(e).display),
);
ok(headsOnPaper.every((d) => d === "table-header-group"),
   "and each child's own header repeats on their own pages");
await page.emulateMedia({ media: "screen" });

console.log("— Which way is progress depends on the goal —");
{
  // A timed prompt count improves by going DOWN — fewer prompts is the
  // goal — so the comparison flips while the words stay the same. The
  // demo has no count goal, and getting this backwards would tell a
  // parent the opposite of the truth, so it is seeded explicitly.
  const T = { sped: 0, genEd: 0, genEdNS: 0, speech: 0, ot: 0, pt: 0, extra: 0 };
  const seeded = {
    students: [{
      id: "kid", name: "Robin", fullName: "Robin Example", targets: { ...T },
      goals: [
        { id: "down", label: "Prompts to start work", type: "count", max: 10, windowMin: 10 },
        { id: "up", label: "Prompts, getting worse", type: "count", max: 10, windowMin: 10 },
      ],
      // Falling prompts = progress. Rising prompts = not.
      data: {
        down: { "2026-09-02": 9, "2026-09-09": 6, "2026-09-16": 2 },
        up: { "2026-09-02": 2, "2026-09-09": 6, "2026-09-16": 9 },
      },
      dataBy: {}, dataTrials: {}, dataNotes: {},
    }],
    masterSchedule: { mon: {}, tue: {}, wed: {}, thu: {}, fri: {} },
    scheduleOverrides: {},
    staff: [{ id: "t", name: "Mr. Tatro", color: "#faca9c", isTeacher: true, active: true }],
    staffTime: { mon: {}, tue: {}, wed: {}, thu: {}, fri: {} },
    plans: [], buses: [],
  };
  const ctx2 = await browser.newContext({ viewport: { width: 1100, height: 950 } });
  const p2 = await ctx2.newPage();
  p2.on("pageerror", (e) => console.log("PAGEERROR:", e.message));
  await p2.addInitScript((st) => {
    sessionStorage.setItem("teacher-lock-skipped", "1");
    localStorage.setItem("lesson-plan-app", JSON.stringify({ version: 17, state: st }));
  }, seeded);
  await p2.goto(`${BASE}#/report/kid`);
  await p2.waitForTimeout(1600);
  const secs = await p2.locator("[data-goal-section]").count();
  ok(secs === 2, `both goals are on the report (${secs})`);
  const byGoal = await p2.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll("[data-goal-section]")].map((el) => [
        el.querySelector("h2").textContent.trim(),
        el.querySelector("[data-goal-summary]")?.textContent ?? "",
      ]),
    ),
  );
  const falling = byGoal["Prompts to start work"] ?? "";
  const rising = byGoal["Prompts, getting worse"] ?? "";
  ok(/Making progress/.test(falling) && !/Not making progress/.test(falling),
     `fewer prompts over time reads as progress (${falling.replace(/\s+/g, " ").slice(0, 80)})`);
  ok(/Not making progress/.test(rising),
     `more prompts over time does not (${rising.replace(/\s+/g, " ").slice(0, 80)})`);
  await ctx2.close();
}

console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
