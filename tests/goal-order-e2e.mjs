import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
const BASE = "http://localhost:4403/App/";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ FAIL: " + m); } };

/**
 * The teacher sets the order of a child's goals.
 *
 * "The order I entered them" used to mean the order they happened to
 * be typed in, which is nobody's working order after the first term.
 * ▲▼ on each row makes it the order the teacher wants to work down,
 * and the Data Tracker reads it — as long as it is on that mode, which
 * the page says when it is not.
 */
const T = { sped: 0, genEd: 0, genEdNS: 0, speech: 0, ot: 0, pt: 0, extra: 0 };
const goal = (id, label) => ({ id, label, type: "percent", max: 100 });
const state = {
  students: [{
    id: "ana", name: "Ana", fullName: "Ana Example", targets: { ...T },
    goals: [goal("g1", "First goal"), goal("g2", "Second goal"), goal("g3", "Third goal")],
    data: {}, dataBy: {}, dataTrials: {}, dataNotes: {},
  }],
  goalOrder: "entered",
  masterSchedule: { mon: {}, tue: {}, wed: {}, thu: {}, fri: {} },
  scheduleOverrides: {},
  staff: [{ id: "t", name: "Mr. Tatro", color: "#faca9c", isTeacher: true, active: true }],
  staffTime: { mon: {}, tue: {}, wed: {}, thu: {}, fri: {} },
  plans: [], buses: [],
};

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" });
const ctx = await browser.newContext({ viewport: { width: 1300, height: 1100 } });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR:", e.message));
await page.addInitScript((s) => {
  sessionStorage.setItem("teacher-lock-skipped", "1");
  if (sessionStorage.getItem("seeded")) return;
  sessionStorage.setItem("seeded", "1");
  localStorage.setItem("lesson-plan-app", JSON.stringify({ version: 24, state: s }));
}, state);

const order = () =>
  page.evaluate(() =>
    JSON.parse(localStorage.getItem("lesson-plan-app"))
      .state.students[0].goals.map((g) => g.id));
const openGoals = async () => {
  await page.locator("text=IEP goals").first().click();
  await page.waitForTimeout(500);
};

await page.goto(`${BASE}#/students`);
await page.waitForTimeout(1500);
await openGoals();

console.log("— Every goal has a handle, and the ends know they are ends —");
ok(await page.locator("[data-goal-up]").count() === 3, "a ▲ on each goal");
ok(await page.locator("[data-goal-down]").count() === 3, "and a ▼");
ok(await page.locator('[data-goal-up="g1"]').isDisabled(), "the first cannot go up");
ok(await page.locator('[data-goal-down="g3"]').isDisabled(), "the last cannot go down");
ok(!(await page.locator('[data-goal-down="g1"]').isDisabled()), "but the first can go down");
ok(!(await page.locator('[data-goal-up="g3"]').isDisabled()), "and the last can go up");

console.log("— ▼ moves a goal one place —");
await page.locator('[data-goal-down="g1"]').click();
await page.waitForTimeout(500);
ok((await order()).join() === "g2,g1,g3", `one place, not to the bottom (${(await order()).join()})`);

console.log("— ▲ brings it back —");
await page.locator('[data-goal-up="g1"]').click();
await page.waitForTimeout(500);
ok((await order()).join() === "g1,g2,g3", "the move is its own undo");

console.log("— The rows follow, so you can see what you did —");
await page.locator('[data-goal-up="g3"]').click();
await page.waitForTimeout(500);
const shown = await page.evaluate(() =>
  [...document.querySelectorAll("input")]
    .map((i) => i.value)
    .filter((v) => /goal$/.test(v)));
ok(shown.join() === "First goal,Third goal,Second goal",
   `the list redraws in the new order (${shown.join(" / ")})`);

console.log("— And it sticks —");
await page.reload();
await page.waitForTimeout(1500);
ok((await order()).join() === "g1,g3,g2", "still there after a reload");

console.log("— The Data Tracker works down the teacher's order —");
await page.goto(`${BASE}#/data`);
await page.waitForTimeout(1600);
{
  const ids = await page.locator("[data-today-goal]").evaluateAll((els) =>
    els.map((e) => e.getAttribute("data-today-goal")));
  ok(ids.join() === "g1,g3,g2",
     `the scoring list is in the order the teacher set (${ids.join()})`);
}

console.log("— Unless it is sorting some other way, and then it says so —");
await page.goto(`${BASE}#/students`);
await page.reload();
await page.waitForTimeout(1500);
await openGoals();
ok(await page.locator("[data-order-overridden]").count() === 0,
   "on 'the order I entered them' there is nothing to warn about");
await page.evaluate(() => {
  const p = JSON.parse(localStorage.getItem("lesson-plan-app"));
  p.state.goalOrder = "leastRecent";
  localStorage.setItem("lesson-plan-app", JSON.stringify(p));
});
await page.reload();
await page.waitForTimeout(1500);
await openGoals();
{
  const note = page.locator("[data-order-overridden]");
  ok(await note.count() === 1, "switching the sort mode says the order is not being used");
  ok(/least recently scored/i.test(await note.innerText()),
     "naming the mode that is winning");
  ok(/Settings/i.test(await note.innerText()), "and where to change it");
  ok(await page.locator("[data-goal-up]").count() === 3,
     "the handles stay — the teacher's own order is still worth setting");
}

console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
