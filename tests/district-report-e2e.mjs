import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
const BASE = "http://localhost:4403/App/";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ FAIL: " + m); } };

/**
 * The district report's two choices: how long, and how much of it.
 *
 * The WHOLE YEAR, because owed minutes are the number a district asks
 * about at the end of one, and adding four quarters up by hand off
 * four printouts is exactly the sum a report should be doing for you.
 *
 * And which SECTIONS print, because progress and owed minutes answer
 * different questions and go to different rooms — a meeting about one
 * does not want the other in the hand-out.
 */
const T = { sped: 0, genEd: 0, genEdNS: 0, speech: 0, ot: 0, pt: 0, extra: 0 };
const miss = (id, date, min) => ({
  id, date, service: "intr", minutes: min, why: "para out",
});
const state = {
  students: [{
    id: "ana", name: "Ana", fullName: "Ana Example", targets: { ...T },
    goals: [{ id: "g1", label: "A goal", type: "percent", max: 100 }],
    data: { g1: { "2026-09-10": 40, "2026-11-10": 60, "2027-02-10": 80, "2027-07-10": 90 } },
    dataBy: {}, dataTrials: {}, dataNotes: {},
    // One miss in each quarter, and one in ESY. The year must be all five.
    missedLog: [
      miss("m1", "2026-09-10", 30),
      miss("m2", "2026-11-10", 30),
      miss("m3", "2027-02-10", 30),
      miss("m4", "2027-05-10", 30),
      miss("m5", "2027-07-10", 45),
    ],
  }],
  calendar: {
    termStart: "2026-08-24",
    termEnd: "2027-06-11",
    quarterEnds: ["2026-10-30", "2027-01-15", "2027-03-26"],
    esyStart: "2027-06-28",
    esyEnd: "2027-07-24",
    schoolDays: ["mon", "tue", "wed", "thu", "fri"],
    noSchoolDays: {},
    rotationLabels: [],
  },
  masterSchedule: { mon: {}, tue: {}, wed: {}, thu: {}, fri: {} },
  scheduleOverrides: {},
  staff: [{ id: "t", name: "Mr. Tatro", color: "#faca9c", isTeacher: true, active: true }],
  staffTime: { mon: {}, tue: {}, wed: {}, thu: {}, fri: {} },
  breakLog: {}, plans: [], buses: [],
};

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1200, height: 1200 } });
await ctx.clock.install({ time: new Date("2026-11-18T09:00:00") });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR:", e.message));
await page.addInitScript((s) => {
  sessionStorage.setItem("teacher-lock-skipped", "1");
  if (sessionStorage.getItem("seeded")) return;
  sessionStorage.setItem("seeded", "1");
  localStorage.setItem("lesson-plan-app", JSON.stringify({ version: 25, state: s }));
}, state);

const periods = () => page.locator("select option").allInnerTexts();
const band = () => page.locator(".report-band").innerText();
/** The "Service min owed" KPI, as a number. */
const owed = async () => {
  const txt = await page.locator("text=Service min owed").locator("xpath=..").innerText();
  return Number((txt.match(/[\d,]+/g) ?? ["0"]).pop().replace(/,/g, ""));
};
const pick = async (label) => {
  await page.selectOption("select", { label });
  await page.waitForTimeout(500);
};

await page.goto(`${BASE}#/district-report`);
await page.waitForTimeout(1800);

console.log("— The whole year is offered, after the parts it is made of —");
{
  const list = await periods();
  ok(list.join("|").includes("Whole year"), `it is in the list (${list.join(" | ")})`);
  ok(list[list.length - 1] === "Whole year",
     "last, because it is the sum and not another part");
  ok(list.filter((l) => /Quarter/.test(l)).length === 4, "the four quarters are still there");
  ok(list.includes("ESY"), "and ESY");
}

console.log("— It is not what the report opens on —");
ok(/Quarter 2/.test(await band()),
   `it opens on the period containing today (${(await band()).split("\n")[2]})`);

console.log("— The parts add up to the year —");
let sum = 0;
for (const label of ["Quarter 1", "Quarter 2", "Quarter 3", "Quarter 4", "ESY"]) {
  await pick(label);
  sum += await owed();
}
await pick("Whole year");
const year = await owed();
ok(sum === 165, `the five parts hold 165 min between them (${sum})`);
ok(year === sum, `and the year is their sum, not one of them (${year})`);

console.log("— It spans the parts, ESY included —");
{
  const line = (await band()).split("\n")[2];
  ok(/Aug 24/.test(line), `it starts at the term's start (${line})`);
  ok(/Jul 24/.test(line),
     "and ends at ESY's end — service owed over the summer is still service owed");
}

console.log("— And it calls itself what it is —");
{
  const text = await band();
  ok(/ANNUAL IMPACT REPORT/i.test(text), "the heading is annual, not quarterly");
  const body = await page.locator(".report-card").innerText();
  ok(!/this quarter/i.test(body), "nothing in it still says 'this quarter'");
  ok(/this year/i.test(body), "it says 'this year' instead");
}
await pick("Quarter 2");
{
  ok(/QUARTERLY IMPACT REPORT/i.test(await band()), "and goes back to quarterly on a quarter");
  ok(/this quarter/i.test(await page.locator(".report-card").innerText()),
     "with the wording to match");
}
await pick("ESY");
ok(/this ESY session/i.test(await page.locator(".report-card").innerText()),
   "ESY is neither a quarter nor a year, and says so");

console.log("— With nothing to add up, there is nothing to offer —");
await page.evaluate(() => {
  const p = JSON.parse(localStorage.getItem("lesson-plan-app"));
  p.state.calendar.quarterEnds = [];
  p.state.calendar.esyStart = "";
  p.state.calendar.esyEnd = "";
  localStorage.setItem("lesson-plan-app", JSON.stringify(p));
});
await page.reload();
await page.waitForTimeout(1500);
{
  const list = await periods();
  ok(!list.includes("Whole year"),
     `one period is already the whole of it, so no sum is offered (${list.join(" | ")})`);
}

console.log("— The sections are ticked on and off —");
await page.evaluate(() => {
  const p = JSON.parse(localStorage.getItem("lesson-plan-app"));
  p.state.calendar.quarterEnds = ["2026-10-30", "2027-01-15", "2027-03-26"];
  p.state.calendar.esyStart = "2027-06-28";
  p.state.calendar.esyEnd = "2027-07-24";
  localStorage.setItem("lesson-plan-app", JSON.stringify(p));
});
await page.reload();
await page.waitForTimeout(1500);
const secs = () =>
  page.locator("[data-sec]").evaluateAll((e) => e.map((x) => x.getAttribute("data-sec")));
const kpis = () => page.locator(".report-card [data-kpi]").allInnerTexts();

{
  ok((await secs()).join() === "progress,services,duty",
     `all three are on to begin with (${(await secs()).join(" ")})`);
  ok((await kpis()).length === 6, "and all six headline numbers show");
}

console.log("— Just the missed services —");
await page.uncheck('[data-show="progress"]');
await page.uncheck('[data-show="duty"]');
await page.waitForTimeout(500);
{
  ok((await secs()).join() === "services", "only the service sections are left");
  const k = (await kpis()).join(" | ");
  ok(!/Goals improving/.test(k),
     `and no headline for a section that is not there (${k})`);
  ok(!/Duty-free/.test(k), "nor for the other one");
  ok(/Service min owed/.test(k), "the service numbers stay");
  ok(/Students served/.test(k), "and so does the roster count, which belongs to neither");
  const foot = await page.locator(".report-card p").last().innerText();
  ok(/Service figures/.test(foot) && !/duty-free/i.test(foot),
     `the closing note promises only what is printed (${foot.replace(/\s+/g, " ")})`);
}

console.log("— The last one cannot be unticked —");
ok(await page.locator('[data-show="services"]').isDisabled(),
   "a report with nothing on it is not a report");
ok(!(await page.locator('[data-show="progress"]').isDisabled()),
   "but the others can still be put back");

console.log("— Just the goals and progress —");
await page.check('[data-show="progress"]');
await page.waitForTimeout(300);
await page.uncheck('[data-show="services"]');
await page.waitForTimeout(500);
{
  ok((await secs()).join() === "progress", "only the progress section is left");
  const k = (await kpis()).join(" | ");
  ok(/Goals improving/.test(k) && !/Service min owed/.test(k),
     "and the headline numbers swap over with it");
  const foot = await page.locator(".report-card p").last().innerText();
  ok(!/figures reflect documented gaps/.test(foot),
     "with nothing owed on the page, the note about gaps goes too");
}

console.log("— The ticks are for the screen, not the paper —");
{
  const printed = await page.locator('[data-show="progress"]').evaluate((el) => {
    const box = el.closest("label");
    return getComputedStyle(box).display;
  });
  ok(printed !== "none", "they show on screen");
  await page.emulateMedia({ media: "print" });
  await page.waitForTimeout(200);
  const onPaper = await page.locator('[data-show="progress"]').evaluate((el) =>
    getComputedStyle(el.closest("label")).display);
  ok(onPaper === "none", "and not on the printout, where they would be noise");
  await page.emulateMedia({ media: "screen" });
}

console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
