import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
const BASE = "http://localhost:4403/App/";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ FAIL: " + m); } };

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" });
const ctx = await browser.newContext({ viewport: { width: 1400, height: 950 } });

/** A week where every child's block says `tag`, so the two weeks are
 *  told apart at a glance and in the store. */
const seed = (tag) => ({
  version: 22,
  state: {
    students: ["a", "b"].map((id, n) => ({
      id, name: ["Avery", "Bartholomew"][n], fullName: ["Avery", "Bartholomew"][n],
      goals: [], data: {},
      targets: { sped: 0, genEd: 0, genEdNS: 0, speech: 0, ot: 0, pt: 0, extra: 0 },
    })),
    staff: [
      { id: "t", name: "Teacher", color: "#faca9c", isTeacher: true, active: true },
      { id: "p1", name: "Dee", color: "#bfdbfe", active: true },
    ],
    masterSchedule: Object.fromEntries(["mon","tue","wed","thu","fri"].map((d) => [d, {
      a: Array.from({ length: 28 }, (_, i) => i === 5
        ? { activity: tag, service: "sped", staffId: "p1" } : null),
      b: Array(28).fill(null),
    }])),
    scheduleOverrides: {}, plans: [], scenarios: [], activeScenarioId: null,
  },
});

const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR:", e.message));
// prompt() with accept() and no argument returns "" — name it properly.
page.on("dialog", (d) => d.accept(d.type() === "prompt" ? "My test" : undefined));
await page.addInitScript((s) => {
  sessionStorage.setItem("teacher-lock-skipped", "1");
  if (sessionStorage.getItem("seeded")) return;
  sessionStorage.setItem("seeded", "1");
  localStorage.setItem("lesson-plan-app", JSON.stringify(s));
}, seed("REAL WEEK"));

const store = () => page.evaluate(() =>
  JSON.parse(localStorage.getItem("lesson-plan-app")).state);
const liveActivity = async () =>
  (await store()).masterSchedule.mon.a[5]?.activity;
/** The test bar lives behind a toolbar toggle. */
const openSchedule = async (p = page) => {
  await p.goto(`${BASE}#/schedule`);
  await p.reload();
  await p.waitForTimeout(1400);
  if ((await p.locator("[data-test-bar]").count()) === 0) {
    await p.locator("button", { hasText: /Test schedule/ }).first().click();
    await p.waitForTimeout(500);
  }
};

console.log("— Make a test and promote it, as the teacher did —");
await openSchedule();
ok(await liveActivity() === "REAL WEEK", "the real week is loaded");
await page.locator("button", { hasText: "+ New test" }).click();
await page.waitForTimeout(800);
// Paint the test so it differs from the real week.
await page.evaluate(() => {
  const s = JSON.parse(localStorage.getItem("lesson-plan-app"));
  for (const d of ["mon","tue","wed","thu","fri"])
    s.state.masterSchedule[d].a[5] = { activity: "TEST WEEK", service: "sped", staffId: "p1" };
  localStorage.setItem("lesson-plan-app", JSON.stringify(s));
});
await page.reload();
await page.waitForTimeout(1400);
ok(await liveActivity() === "TEST WEEK", "the test is what is being edited");
const testName = (await store()).scenarios[0].name;
await page.locator("[data-test-promote]").click();
await page.waitForTimeout(900);

console.log("— It is real now, and the old week is kept —");
let st = await store();
ok(await liveActivity() === "TEST WEEK", "the test became the real schedule");
ok(st.activeScenarioId === null, "and is no longer a test");
ok(st.scenarios.some((x) => /^Replaced/.test(x.name)),
   `the week it replaced is kept (${st.scenarios.map((x) => x.name).join(", ")})`);
ok(!!st.lastPromotion, "and the promotion is recorded so it can be undone");
ok(st.lastPromotion.testName === testName,
   `remembering what the test was called ("${st.lastPromotion.testName}")`);

console.log("— Undo puts the real week back —");
await openSchedule();
ok(await page.locator("[data-undo-promote]").count() === 1, "the button is there");
await page.locator("[data-undo-promote]").click();
await page.waitForTimeout(500);
const panel = page.locator("[data-restore-panel]");
ok(await panel.count() === 1, "it opens a list of the weeks you have saved");
ok(/the week you replaced/.test(await panel.innerText()),
   "with the one you replaced marked as such");
ok(/blocks differ from the real schedule/.test(await panel.innerText()),
   "and how far each one is from what is real now");
await panel.locator("[data-restore-pick]").first().click();
await page.waitForTimeout(1000);
ok(await page.locator("[data-restore-done]").count() === 1,
   "and it says plainly that the swap happened");
ok(await liveActivity() === "REAL WEEK", "the real week is the real schedule again");
st = await store();
ok(st.scenarios.some((x) => x.name === testName),
   `and the promoted week is a test again under its own name ("${testName}")`);
ok(!st.scenarios.some((x) => x.id === "consumed"), "the snapshot is consumed");
ok(st.scenarios.length === 1,
   `exactly one week is saved afterwards, not two (${st.scenarios.map((x) => x.name).join(", ")})`);
ok(st.lastPromotion === null, "there is nothing left to undo");
ok((await page.locator("[data-restore-done]").innerText()).includes("Default week"),
   "including the reason the grid might still look the same");

console.log("— Nothing was thrown away —");
await page.locator("button", { hasText: testName }).first().click().catch(() => {});
await page.waitForTimeout(900);
st = await store();
ok(st.scenarios.length === 1, "exactly one test schedule exists");
const kept = st.scenarios[0];
ok(kept.masterSchedule.mon.a[5].activity === "TEST WEEK",
   "and it still holds the week that was briefly real");

console.log("— A promotion made before this existed can still be undone —");
{
  const p2 = await ctx.newPage();
  p2.on("dialog", (d) => d.accept(d.type() === "prompt" ? "My test" : undefined));
  await p2.addInitScript((s) => {
    sessionStorage.setItem("teacher-lock-skipped", "1");
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    // Exactly what the old promote left: no mark, just the snapshot.
    s.state.scenarios = [{
      id: "snap-1", name: "Replaced 16 Sep", createdAt: "2026-09-16T12:00:00.000Z",
      masterSchedule: JSON.parse(JSON.stringify(s.state.masterSchedule)),
      staffTime: {},
    }];
    for (const d of ["mon","tue","wed","thu","fri"])
      s.state.masterSchedule[d].a[5] = { activity: "TEST WEEK", service: "sped", staffId: "p1" };
    localStorage.setItem("lesson-plan-app", JSON.stringify(s));
  }, seed("REAL WEEK"));
  await openSchedule(p2);
  ok(await p2.locator("[data-undo-promote]").count() === 1,
     "the button is there for a promotion made before the mark existed");
  await p2.locator("[data-undo-promote]").click();
  await p2.waitForTimeout(500);
  ok(/the week you replaced/.test(await p2.locator("[data-restore-panel]").innerText()),
     "and the orphaned snapshot is still the one pointed at");
  await p2.locator("[data-restore-pick]").first().click();
  await p2.waitForTimeout(1000);
  const back = await p2.evaluate(() =>
    JSON.parse(localStorage.getItem("lesson-plan-app")).state.masterSchedule.mon.a[5].activity);
  ok(back === "REAL WEEK", "and puts that week back too");
  await p2.close();
}

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
