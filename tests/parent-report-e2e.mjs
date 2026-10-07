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

console.log("— And a starting point, so the goal line means something —");
ok(await page.locator("[data-baseline-line]").count() > 0, "the baseline is drawn too");
ok(/started at/.test(summary), "and named in the summary line");
const baseGeom = await page.locator("[data-goal-section]").first().evaluate((el) => {
  const line = el.querySelector("[data-baseline-line] line");
  const label = el.querySelector("[data-baseline-line] text").textContent;
  const goal = el.querySelector("[data-target-line] line");
  return {
    y: +line.getAttribute("y1"),
    label,
    goalY: +goal.getAttribute("y1"),
    dash: line.getAttribute("stroke-dasharray"),
    goalDash: goal.getAttribute("stroke-dasharray"),
    stroke: line.getAttribute("stroke"),
    goalStroke: goal.getAttribute("stroke"),
  };
});
ok(/start 25%/.test(baseGeom.label), `the line is labelled (${baseGeom.label})`);
// PAD.t 8, inner height 92, baseline 25 of 100 → 8 + 92 - 23.
ok(Math.abs(baseGeom.y - 77) < 0.5,
   `drawn at the baseline's own height on the scale (y=${baseGeom.y})`);
ok(baseGeom.y > baseGeom.goalY,
   "below the goal line, because the child started below the criterion");
ok(baseGeom.stroke !== baseGeom.goalStroke && baseGeom.dash !== baseGeom.goalDash,
   "and told apart from it by colour AND dash, not colour alone");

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

console.log("— A goal at its criterion says so, ahead of the direction —");
{
  // The case that prompted this: a child sitting at the target all
  // quarter was being told "Not making progress" because the line was
  // flat. Arriving is the best news on the page, not the worst.
  const T = { sped: 0, genEd: 0, genEdNS: 0, speech: 0, ot: 0, pt: 0, extra: 0 };
  const seeded = {
    students: [{
      id: "kid", name: "Robin", fullName: "Robin Example", targets: { ...T },
      goals: [
        // Flat at 95 with a target of 80: met, though it is not rising.
        { id: "held", label: "Held at criterion", type: "percent", max: 100, target: 80 },
        // Rising hard but still short of 80: progress, not met.
        { id: "climbing", label: "Climbing, not there", type: "percent", max: 100, target: 80 },
        // No target at all: the direction is all there is to say.
        { id: "untargeted", label: "No criterion set", type: "percent", max: 100 },
        // A prompt count: the target is a ceiling, so met is BELOW it.
        { id: "prompts", label: "Prompts to start", type: "count", max: 10, windowMin: 10, target: 3, baseline: 8 },
      ],
      data: {
        held: { "2026-09-02": 95, "2026-09-09": 95, "2026-09-16": 95 },
        climbing: { "2026-09-02": 20, "2026-09-09": 45, "2026-09-16": 70 },
        untargeted: { "2026-09-02": 20, "2026-09-09": 45, "2026-09-16": 70 },
        prompts: { "2026-09-02": 3, "2026-09-09": 2, "2026-09-16": 2 },
      },
      dataBy: {}, dataTrials: {}, dataNotes: {},
    }],
    masterSchedule: { mon: {}, tue: {}, wed: {}, thu: {}, fri: {} },
    scheduleOverrides: {},
    staff: [{ id: "t", name: "Mr. Tatro", color: "#faca9c", isTeacher: true, active: true }],
    staffTime: { mon: {}, tue: {}, wed: {}, thu: {}, fri: {} },
    plans: [], buses: [],
  };
  const ctx3 = await browser.newContext({ viewport: { width: 1100, height: 1100 } });
  const p3 = await ctx3.newPage();
  p3.on("pageerror", (e) => console.log("PAGEERROR:", e.message));
  await p3.addInitScript((st) => {
    sessionStorage.setItem("teacher-lock-skipped", "1");
    localStorage.setItem("lesson-plan-app", JSON.stringify({ version: 17, state: st }));
  }, seeded);
  await p3.goto(`${BASE}#/report/kid`);
  await p3.waitForTimeout(1600);
  const said = await p3.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll("[data-goal-section]")].map((el) => [
        el.querySelector("h2").textContent.trim(),
        el.querySelector("[data-goal-verdict]")?.textContent?.trim() ?? "(none)",
      ]),
    ),
  );
  ok(said["Held at criterion"] === "Goal met",
     `flat at 95 against a target of 80 reads as met (${said["Held at criterion"]})`);
  ok(said["Climbing, not there"] === "Making progress",
     `rising but short of the target is progress, not met (${said["Climbing, not there"]})`);
  ok(said["No criterion set"] === "Making progress",
     `a goal with no target still gets a direction (${said["No criterion set"]})`);
  ok(said["Prompts to start"] === "Goal met",
     `on a prompt count, met means at or BELOW the ceiling (${said["Prompts to start"]})`);
  const green = await p3.evaluate(() => {
    const el = [...document.querySelectorAll("[data-goal-section]")]
      .find((x) => x.querySelector("h2").textContent.includes("Held at"))
      .querySelector("[data-goal-verdict]");
    return getComputedStyle(el).color;
  });
  ok(/rgb\(4, 120, 87\)|rgb\(5, 150, 105\)/.test(green),
     `and it is the one line on the page in green (${green})`);

  // On a timed count fewer is better, so the child STARTED above the
  // ceiling and is working down to it. The lines must come out that
  // way round, or the graph tells a parent the opposite of the truth.
  const countLines = await p3.evaluate(() => {
    const el = [...document.querySelectorAll("[data-goal-section]")]
      .find((x) => x.querySelector("h2").textContent.includes("Prompts to start"));
    return {
      base: +el.querySelector("[data-baseline-line] line").getAttribute("y1"),
      goal: +el.querySelector("[data-target-line] line").getAttribute("y1"),
      label: el.querySelector("[data-baseline-line] text").textContent,
    };
  });
  ok(/start 8/.test(countLines.label), `the starting count is drawn (${countLines.label})`);
  ok(countLines.base < countLines.goal,
     "and sits ABOVE the goal line, because the child began needing more prompts");

  // A goal with no baseline draws no line, the way no target draws none.
  const none = await p3.evaluate(() =>
    [...document.querySelectorAll("[data-goal-section]")]
      .find((x) => x.querySelector("h2").textContent.includes("No criterion set"))
      .querySelectorAll("[data-baseline-line], [data-target-line]").length);
  ok(none === 0, "a goal with neither set draws neither line, rather than inventing one");
  await ctx3.close();
}

console.log("— One good morning is not a met goal —");
{
  const T = { sped: 0, genEd: 0, genEdNS: 0, speech: 0, ot: 0, pt: 0, extra: 0 };
  const thin = {
    students: [{
      id: "kid", name: "Robin", fullName: "Robin Example", targets: { ...T },
      goals: [{ id: "lucky", label: "Two good days", type: "percent", max: 100, target: 80 }],
      data: { lucky: { "2026-09-09": 90, "2026-09-16": 95 } },
      dataBy: {}, dataTrials: {}, dataNotes: {},
    }],
    masterSchedule: { mon: {}, tue: {}, wed: {}, thu: {}, fri: {} },
    scheduleOverrides: {},
    staff: [{ id: "t", name: "Mr. Tatro", color: "#faca9c", isTeacher: true, active: true }],
    staffTime: { mon: {}, tue: {}, wed: {}, thu: {}, fri: {} },
    plans: [], buses: [],
  };
  const ctx4 = await browser.newContext({ viewport: { width: 1100, height: 900 } });
  const p4 = await ctx4.newPage();
  await p4.addInitScript((st) => {
    sessionStorage.setItem("teacher-lock-skipped", "1");
    localStorage.setItem("lesson-plan-app", JSON.stringify({ version: 17, state: st }));
  }, thin);
  await p4.goto(`${BASE}#/report/kid`);
  await p4.waitForTimeout(1500);
  ok(await p4.locator("[data-goal-verdict]").count() === 0,
     "two scores above the target claim nothing — it needs the same three the direction does");
  ok(/average so far/.test(await p4.locator("[data-goal-summary]").innerText()),
     "the numbers are still shown, just without a verdict");
  await ctx4.close();
}

console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
