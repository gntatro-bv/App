import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
const BASE = "http://localhost:4403/App/";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ FAIL: " + m); } };

/**
 * Deleting a goal asks first.
 *
 * It is the one irreversible thing on the Students page — there is no
 * undo for it, and a goal scored since September is a year of
 * somebody's work. So the × only asks, and what it asks names the goal
 * and counts what is about to stop being readable anywhere.
 */
const T = { sped: 0, genEd: 0, genEdNS: 0, speech: 0, ot: 0, pt: 0, extra: 0 };
const state = {
  students: [{
    id: "ana", name: "Ana", fullName: "Ana Example", targets: { ...T },
    goals: [
      { id: "g1", label: "Follows 2-step directions", type: "percent", max: 100 },
      { id: "g2", label: "Independent work minutes", type: "numeric", max: 20 },
      { id: "g3", label: "Never scored", type: "percent", max: 100 },
    ],
    data: {
      g1: { "2026-09-14": 60, "2026-09-21": 70, "2026-10-01": 80 },
      g2: { "2026-09-30": 12 },
    },
    dataBy: {}, dataTrials: {},
    dataNotes: { g1: { "2026-09-21": "refused twice, then got it" } },
  }],
  masterSchedule: { mon: {}, tue: {}, wed: {}, thu: {}, fri: {} },
  scheduleOverrides: {},
  staff: [{ id: "tatro", name: "Mr. Tatro", color: "#faca9c", isTeacher: true, active: true }],
  staffTime: { mon: {}, tue: {}, wed: {}, thu: {}, fri: {} },
  plans: [], buses: [],
};

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" });
const ctx = await browser.newContext({ viewport: { width: 1400, height: 1100 } });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR:", e.message));
await page.addInitScript((s) => {
  sessionStorage.setItem("teacher-lock-skipped", "1");
  if (sessionStorage.getItem("seeded")) return;
  sessionStorage.setItem("seeded", "1");
  localStorage.setItem("lesson-plan-app", JSON.stringify({ version: 24, state: s }));
}, state);

const student = () =>
  page.evaluate(() =>
    JSON.parse(localStorage.getItem("lesson-plan-app")).state.students[0]);
const goals = () =>
  page.evaluate(() =>
    JSON.parse(localStorage.getItem("lesson-plan-app")).state.students[0].goals);
const goalIds = async () => (await goals()).map((g) => g.id);
const panel = () => page.locator("[data-delete-goal-confirm]");

await page.goto(`${BASE}#/students`);
await page.waitForTimeout(1500);
// Goals live behind the card's toggle.
await page.locator("text=Goals").first().click();
await page.waitForTimeout(500);

console.log("— Every box on a goal row says what it is —");
{
  const row = page.locator("[data-goal-baseline='g1']").locator("xpath=ancestor::div[1]");
  const labels = await row.evaluate((el) =>
    [...el.querySelectorAll("label > span")].map((s) => s.textContent.trim()));
  ok(labels.join(" | ").toUpperCase() === "MEASURE | BASELINE | GOAL | GRAPH TOP | MINE ONLY",
     `each field is captioned (${labels.join(" | ")})`);
  ok(await page.locator("[data-goal-baseline='g1']").count() === 1,
     "and there is a baseline box beside the goal");
  // The name used to be squeezed beside six boxes and showed "CVC Wor".
  const w = await page.evaluate(() => {
    const i = [...document.querySelectorAll("input")]
      .find((x) => x.value === "Follows 2-step directions");
    return { box: i.getBoundingClientRect().width, scroll: i.scrollWidth };
  });
  ok(w.box >= w.scroll - 1,
     `the goal name is not cut off by its own box (${Math.round(w.box)}px for ${w.scroll}px)`);
}

console.log("— Baseline and goal are kept apart, and persist —");
await page.locator("[data-goal-baseline='g1']").fill("20");
await page.locator("[data-goal-target='g1']").fill("85");
await page.waitForTimeout(600);
{
  const g = (await goals()).find((x) => x.id === "g1");
  ok(g.baseline === 20, "the baseline is stored on the goal");
  ok(g.target === 85, "and the goal, which is a different number");
  ok(g.max === 100, "the graph top is untouched by either");
}
await page.reload();
await page.waitForTimeout(1200);
await page.locator("text=Goals").first().click();
await page.waitForTimeout(500);
ok(await page.locator("[data-goal-baseline='g1']").inputValue() === "20",
   "the baseline comes back after a reload");

console.log("— Clearing a baseline means no line, not a zero —");
await page.locator("[data-goal-baseline='g1']").fill("");
await page.waitForTimeout(600);
ok((await goals()).find((x) => x.id === "g1").baseline === undefined,
   "an empty box leaves the goal with no baseline at all");

console.log("— The × asks, it does not delete —");
ok(await page.locator("[data-delete-goal]").count() === 3, "every goal has a ×");
await page.locator('[data-delete-goal="g1"]').click();
await page.waitForTimeout(400);
ok(await panel().count() === 1, "pressing it opens a second box");
ok((await goalIds()).includes("g1"), "and the goal is still there");

console.log("— The box says what is about to go —");
const text = await panel().textContent();
ok(text.includes("Follows 2-step directions"), "it names the goal, so it cannot be the wrong one");
ok(/3 scores/.test(text), "counts the scores");
ok(text.includes("Sep") && text.includes("Oct"), "and gives the span they cover");
ok(/1 note/.test(text), "names the note that goes with them");
ok(text.includes("Nothing puts it back"), "and says plainly that it cannot be undone");
ok(/are deleted with it/.test(text), "and that the scores are deleted, not merely hidden");
ok(await page.locator("[data-goal-csv]").count() === 1,
   "the file is offered before the button that needs it");
ok((await page.locator("[data-goal-csv]").textContent()).includes("Ana"),
   "named after the child, because it saves all of them");
ok(/Delete the goal and its 3 scores/.test(
     await page.locator("[data-delete-goal-confirm-btn]").textContent()),
   "and the delete button says what it is about to take");

console.log("— Keeping it keeps it —");
await page.locator("[data-delete-goal-cancel]").click();
await page.waitForTimeout(400);
ok(await panel().count() === 0, "the box closes");
ok((await goalIds()).join() === "g1,g2,g3", "and nothing was deleted");

console.log("— The × closes its own box, so a double-tap is harmless —");
await page.locator('[data-delete-goal="g1"]').click();
await page.waitForTimeout(300);
await page.locator('[data-delete-goal="g1"]').click();
await page.waitForTimeout(300);
ok(await panel().count() === 0, "a second press on × puts the box away");
ok((await goalIds()).includes("g1"), "and still deletes nothing");

console.log("— Only one box at a time —");
await page.locator('[data-delete-goal="g1"]').click();
await page.waitForTimeout(300);
await page.locator('[data-delete-goal="g2"]').click();
await page.waitForTimeout(400);
ok(await panel().count() === 1, "opening another closes the first");
ok((await panel().textContent()).includes("Independent work minutes"),
   "and the box is about the goal just pressed");

console.log("— A goal nobody has scored says so, rather than counting to zero —");
await page.locator('[data-delete-goal="g3"]').click();
await page.waitForTimeout(400);
ok((await panel().textContent()).includes("never been scored"),
   "it says it has never been scored");
ok(!/0 scores/.test(await panel().textContent()), "not \"0 scores\"");

console.log("— Pause is offered, because that is usually what was meant —");
ok(await page.locator("[data-delete-goal-pause]").count() === 1, "the box offers ⏸ Pause instead");
await page.locator("[data-delete-goal-pause]").click();
await page.waitForTimeout(500);
ok(await panel().count() === 0, "taking it closes the box");
const g3 = (await goals()).find((g) => g.id === "g3");
ok(!!g3, "the goal is still there");
ok(!!g3.pausedUntil, "paused instead of deleted");

console.log("— The file saves every goal this child has, not just the one going —");
await page.locator('[data-delete-goal="g1"]').click();
await page.waitForTimeout(400);
const dl = page.waitForEvent("download");
await page.locator("[data-goal-csv]").click();
const file = await dl;
ok(/^Ana-Example-goal-data-\d{4}-\d{2}-\d{2}\.csv$/.test(file.suggestedFilename()),
   `the file is named for the child and the day (${file.suggestedFilename()})`);
const csv = await (await import("node:fs/promises")).readFile(await file.path(), "utf8");
ok(csv.charCodeAt(0) === 0xfeff, "it opens in Excel as UTF-8, not as mojibake");
ok(csv.includes("Follows 2-step directions"), "the goal about to be deleted is in it");
ok(csv.includes("Independent work minutes"), "and so are the child's other goals");
ok(csv.includes("Never scored"), "including one nobody has scored");
ok(csv.includes("2026-09-14,60"), "with the dates and the scores");
ok(/Student,Goal,Type,Baseline,Goal,Graph top,/.test(csv),
   "and columns for where the child started and where they are going");
ok(csv.includes("refused twice, then got it"), "and the notes beside them");
ok(await page.locator("[data-goal-csv-saved]").count() === 1,
   "and the box says it was saved, so a second press is a choice not a guess");
await page.locator("[data-delete-goal-cancel]").click();
await page.waitForTimeout(300);
await page.locator('[data-delete-goal="g1"]').click();
await page.waitForTimeout(400);
ok(await page.locator("[data-goal-csv]").count() === 1,
   "re-opening offers the file again rather than claiming an older save still stands");

console.log("— The second press is the one that deletes —");
await page.locator("[data-delete-goal-confirm-btn]").click();
await page.waitForTimeout(600);
ok(await panel().count() === 0, "the box closes");
ok(!(await goalIds()).includes("g1"), "and the goal is gone");
ok((await goalIds()).join() === "g2,g3", "the others are untouched");
const after = await student();
ok(after.data.g1 === undefined, "its scores are deleted, not left behind as dead weight");
ok(after.dataNotes?.g1 === undefined, "and so is its note");
ok(Object.keys(after.data.g2 ?? {}).length === 1,
   "while another goal's scores are exactly where they were");

console.log("— It survives a reload, so it really was saved —");
await page.reload();
await page.waitForTimeout(1200);
ok((await goalIds()).join() === "g2,g3", "still gone after a reload");
ok((await student()).data.g1 === undefined, "scores and all");

console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
