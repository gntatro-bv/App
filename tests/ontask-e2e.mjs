import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
const BASE = "http://localhost:4403/App/";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ FAIL: " + m); } };

/**
 * The on-task timer: a chess clock for one child.
 *
 * Two big buttons and only one runs; Pause stops both and paused time
 * counts as NEITHER, because a fire drill in the middle of an
 * observation is not off task. It is its own record rather than a
 * goal, and the prompt count is saved on the same record as the
 * percentage because the two are read together.
 */
const T = { sped: 0, genEd: 0, genEdNS: 0, speech: 0, ot: 0, pt: 0, extra: 0 };
const state = {
  students: [
    {
      id: "ana", name: "Ana", fullName: "Ana Example", targets: { ...T },
      goals: [{ id: "g1", label: "A goal", type: "percent", max: 100 }],
      data: {}, dataBy: {}, dataTrials: {}, dataNotes: {},
      onTaskEnabled: true,
    },
    {
      id: "bo", name: "Bo", fullName: "Bo Example", targets: { ...T },
      goals: [{ id: "g2", label: "Another", type: "percent", max: 100 }],
      data: {}, dataBy: {}, dataTrials: {}, dataNotes: {},
    },
  ],
  masterSchedule: { mon: {}, tue: {}, wed: {}, thu: {}, fri: {} },
  scheduleOverrides: {},
  staff: [{ id: "t", name: "Mr. Tatro", color: "#faca9c", isTeacher: true, active: true }],
  staffTime: { mon: {}, tue: {}, wed: {}, thu: {}, fri: {} },
  plans: [], buses: [],
};

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" });
const ctx = await browser.newContext({ viewport: { width: 1300, height: 1100 } });
await ctx.clock.install({ time: new Date("2026-11-04T09:00:00") });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR:", e.message));
page.on("dialog", (d) => d.accept());
await page.addInitScript((s) => {
  sessionStorage.setItem("teacher-lock-skipped", "1");
  if (sessionStorage.getItem("seeded")) return;
  sessionStorage.setItem("seeded", "1");
  localStorage.setItem("lesson-plan-app", JSON.stringify({ version: 25, state: s }));
}, state);

const kid = (id) =>
  page.evaluate((i) =>
    JSON.parse(localStorage.getItem("lesson-plan-app"))
      .state.students.find((s) => s.id === i), id);
const clockOf = (side) => page.locator(`[data-ontask-clock="${side}"]`).innerText();
const pct = () => page.locator("[data-ontask-pct]").innerText();
/** Let the half-second tick land after moving the fake clock. */
const run = async (sec) => {
  await ctx.clock.runFor(sec * 1000);
  await page.waitForTimeout(120);
};

await page.goto(`${BASE}#/data`);
await page.waitForTimeout(1500);

console.log("— It is only there for the children it was turned on for —");
ok(await page.locator("[data-ontask-panel]").count() === 1, "Ana has the timer");
await page.locator('[data-student-tab="bo"]').click();
await page.waitForTimeout(400);
ok(await page.locator("[data-ontask-panel]").count() === 0,
   "Bo does not — a timer on every card is a timer nobody reads");
await page.locator('[data-student-tab="ana"]').click();
await page.waitForTimeout(400);

console.log("— One clock runs, and tapping the other hands the time over —");
await page.locator('[data-ontask-side="on"]').click();
await run(30);
ok(await clockOf("on") === "0:30", `the on clock counts (${await clockOf("on")})`);
ok(await clockOf("off") === "0:00", "and the other one does not");
await page.locator('[data-ontask-side="off"]').click();
await run(10);
ok(await clockOf("on") === "0:30", "handing over banks what the first had");
ok(await clockOf("off") === "0:10", "and the second takes it from there");
ok(/75% on task/.test(await pct()), `the percentage is of the two together (${await pct()})`);

console.log("— A double-tap must not stop an observation —");
await page.locator('[data-ontask-side="off"]').click();
await run(10);
ok(await clockOf("off") === "0:20", "tapping the running side again just keeps running");

console.log("— Pause stops both, and that time lands in neither —");
await page.locator("[data-ontask-pause]").click();
await run(300);
ok(await clockOf("on") === "0:30" && await clockOf("off") === "0:20",
   "five minutes away moved neither clock");
ok(/60% on task/.test(await pct()), "so the number the tool reports is unchanged");
await page.locator('[data-ontask-side="on"]').click();
await run(10);
ok(await clockOf("on") === "0:40", "resuming carries on from the banked time");

console.log("— The prompt counter, and a way back from one tap too many —");
for (let i = 0; i < 3; i++) await page.locator("[data-ontask-prompt]").click();
await page.waitForTimeout(200);
ok(await page.locator("[data-ontask-prompts]").innerText() === "3", "three prompts counted");
await page.locator("[data-ontask-unprompt]").click();
await page.waitForTimeout(200);
ok(await page.locator("[data-ontask-prompts]").innerText() === "2", "↶ takes one back");

console.log("— Saving writes one record with all of it on —");
await page.locator("[data-ontask-activity]").fill("Independent math");
await page.locator("[data-ontask-note]").fill("Settled after a reminder");
await page.locator("[data-ontask-save]").click();
await page.waitForTimeout(600);
{
  const o = (await kid("ana")).onTask;
  ok(o?.length === 1, "one observation filed");
  ok(o[0].on === 40 && o[0].off === 20, `the two clocks as measured (${o[0].on}/${o[0].off})`);
  ok(o[0].prompts === 2, "with the prompt count on the same record");
  ok(o[0].activity === "Independent math", "and what they were doing");
  ok(o[0].note === "Settled after a reminder", "and the note");
  ok(o[0].target === undefined, "no window, because none was set");
  ok(o[0].date === "2026-11-04", "filed against today");
}
ok(await clockOf("on") === "0:00" && await clockOf("off") === "0:00",
   "and the timer is clear for the next one");

console.log("— The history reads as a row of observations —");
{
  const row = page.locator("[data-ontask-row]").first();
  ok(await page.locator("[data-ontask-row]").count() === 1, "the observation is listed");
  const text = await row.innerText();
  ok(/67%/.test(text), `with the percentage first (${text.replace(/\n/g, " ")})`);
  ok(/0\.7 on/.test(text) && /0\.3 off/.test(text), "the minutes each way");
  ok(/2 prompts/.test(text), "and the prompts");
}

console.log("— A set window counts the whole observation down and stops itself —");
await page.locator("[data-ontask-minutes]").fill("2");
await page.locator('[data-ontask-side="on"]').click();
await run(30);
ok(/1:30 left/.test(await page.locator("[data-ontask-left]").innerText()),
   `it counts down from the set time (${await page.locator("[data-ontask-left]").innerText()})`);
ok(await page.locator("[data-ontask-minutes]").isDisabled(),
   "the box locks once it is running, so the window cannot move under the observation");
await page.locator('[data-ontask-side="off"]').click();
await run(30);
ok(/1:00 left/.test(await page.locator("[data-ontask-left]").innerText()),
   "off-task time runs it down too — the window is the observation, not the work");
await page.locator("[data-ontask-pause]").click();
await run(120);
ok(/1:00 left/.test(await page.locator("[data-ontask-left]").innerText()),
   "pausing does not eat the window");
await page.locator('[data-ontask-side="on"]').click();
await run(75);
ok(await page.locator("[data-ontask-pause]").isDisabled(),
   "at zero it stops itself rather than running on");
{
  const on = await clockOf("on"), off = await clockOf("off");
  ok(on === "1:30" && off === "0:30", `and it stops at the window, not past it (${on} + ${off})`);
}
await page.locator("[data-ontask-save]").click();
await page.waitForTimeout(600);
{
  const o = (await kid("ana")).onTask;
  ok(o.length === 2, "the second observation is filed");
  ok(o[1].target === 120, "and remembers it was a two-minute window");
}

console.log("— Discard throws one away —");
await page.locator('[data-ontask-side="on"]').click();
await run(20);
await page.locator("[data-ontask-discard]").click();
await page.waitForTimeout(500);
ok((await kid("ana")).onTask.length === 2, "nothing was filed");
ok(await clockOf("on") === "0:00", "and the clocks are clear");

console.log("— An observation can be removed, and it all survives a reload —");
await page.reload();
await page.waitForTimeout(1500);
ok(await page.locator("[data-ontask-row]").count() === 2, "both are still listed after a reload");
const firstId = await page.locator("[data-ontask-row]").first().getAttribute("data-ontask-row");
await page.locator(`[data-ontask-remove="${firstId}"]`).click();
await page.waitForTimeout(600);
ok((await kid("ana")).onTask.length === 1, "× removes that one observation");

console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
