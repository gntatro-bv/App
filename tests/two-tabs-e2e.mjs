import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
import { TEST_KEYS, fakeSupabase, linkParam } from "./fakesupa.mjs";
const BASE = "http://localhost:4403/App/";
const HOST = "https://fake.supabase.co";
const ROOM = "cccccccc-1111-4222-8333-444444444444";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ FAIL: " + m); } };

/**
 * Two tabs must not eat each other's work.
 *
 * Every tab keeps the whole store in memory and writes all of it to
 * local storage on any change. A second tab left open on another page
 * therefore holds a snapshot from the moment it was opened — and the
 * moment anything makes it write (the two-minute auto-sync tick will
 * do it on its own), that stale snapshot lands on top of everything
 * the working tab has done since.
 *
 * The symptom is exactly a day's scores disappearing: whatever was
 * entered before the second tab opened is in both copies and survives;
 * everything entered after it is only in the working tab and does not.
 */
const T = { sped: 0, genEd: 0, genEdNS: 0, speech: 0, ot: 0, pt: 0, extra: 0 };
const today = new Date().toISOString().slice(0, 10);
const state = {
  students: [{
    id: "ana", name: "Ana", fullName: "Ana Example", targets: { ...T },
    goals: [
      { id: "g1", label: "Follows 2-step directions", type: "percent", max: 100 },
      { id: "g2", label: "Independent work minutes", type: "numeric", max: 20 },
    ],
    data: { g1: { "2026-09-28": 55 } },
    dataBy: {}, dataTrials: {}, dataNotes: {},
  }],
  syncConfig: { url: HOST, anonKey: "anon", roomId: ROOM, pin: "1234", ...TEST_KEYS },
  masterSchedule: { mon: {}, tue: {}, wed: {}, thu: {}, fri: {} },
  scheduleOverrides: {},
  staff: [{ id: "tatro", name: "Mr. Tatro", color: "#faca9c", isTeacher: true, active: true }],
  staffTime: { mon: {}, tue: {}, wed: {}, thu: {}, fri: {} },
  plans: [], buses: [],
};

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" });
const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
fakeSupabase(ctx, { host: HOST });
await ctx.addInitScript((s) => {
  sessionStorage.setItem("teacher-lock-skipped", "1");
  if (localStorage.getItem("lesson-plan-app")) return;
  localStorage.setItem("lesson-plan-app", JSON.stringify({ version: 17, state: s }));
}, state);

const stored = (pg) =>
  pg.evaluate(() =>
    JSON.parse(localStorage.getItem("lesson-plan-app")).state.students[0].data,
  );

// Tab one: the teacher's Data Tracker, where the scoring happens.
const work = await ctx.newPage();
work.on("pageerror", (e) => console.log("PAGEERROR(work):", e.message));
await work.goto(`${BASE}#/data`);
await work.waitForTimeout(1600);

// Tab two: opened at the same moment and left on another page — the
// parent report, the rubrics page, the board. Its store is a snapshot
// of right now.
const idle = await ctx.newPage();
idle.on("pageerror", (e) => console.log("PAGEERROR(idle):", e.message));
await idle.goto(`${BASE}#/students`);
await idle.waitForTimeout(1600);

console.log("— The working tab scores a goal —");
await work.bringToFront();
const box = work.locator('input[type="number"]').first();
await box.fill("88");
await box.press("Enter");
await work.waitForTimeout(800);
const afterEntry = await stored(work);
ok(afterEntry.g1?.[today] === 88 || afterEntry.g2?.[today] === 88,
   `the score is in local storage (${JSON.stringify(afterEntry)})`);

console.log("— Then the idle tab writes, as its auto-sync does every 2 minutes —");
// No test hook, and none needed: the auto-sync pulls on window focus
// as well as on its timer, and it stamps setLastAutoSyncAt afterwards.
// That is a store change, and a store change persists the whole of
// THAT tab's state. Switching tabs is all it takes.
await idle.evaluate(() => window.dispatchEvent(new Event("focus")));
await idle.waitForTimeout(2000);

const afterIdle = await stored(work);
const survived = afterIdle.g1?.[today] === 88 || afterIdle.g2?.[today] === 88;
ok(survived,
   `the score is still there after the other tab wrote (${JSON.stringify(afterIdle)})`);

console.log("— And the working tab still shows it after a reload —");
await work.reload();
await work.waitForTimeout(1600);
const afterReload = await stored(work);
ok(afterReload.g1?.[today] === 88 || afterReload.g2?.[today] === 88,
   `survives coming back to the page (${JSON.stringify(afterReload)})`);
ok(afterReload.g1?.["2026-09-28"] === 55, "and the older day is intact");

console.log("— The other tab catches up rather than staying stale —");
await idle.bringToFront();
await idle.evaluate(() => window.dispatchEvent(new Event("focus")));
await idle.waitForTimeout(1500);
const idleSees = await stored(idle);
ok(idleSees.g1?.[today] === 88 || idleSees.g2?.[today] === 88,
   `the idle tab now holds the score too (${JSON.stringify(idleSees)})`);

console.log("— And work done in either tab survives the other —");
// The second tab scores the OTHER goal. Both must end up kept.
await idle.goto(`${BASE}#/data`);
await idle.waitForTimeout(1600);
const boxes = idle.locator('input[type="number"]');
const n = await boxes.count();
let typed = false;
for (let i = 0; i < n && !typed; i++) {
  const b = boxes.nth(i);
  if ((await b.inputValue()) === "") {
    await b.fill("7");
    await b.press("Enter");
    typed = true;
  }
}
ok(typed, "the second tab scores something of its own");
await idle.waitForTimeout(900);
await work.bringToFront();
await work.evaluate(() => window.dispatchEvent(new Event("focus")));
await work.waitForTimeout(1500);
const both = await stored(work);
const values = Object.values(both).flatMap((d) => Object.values(d));
ok(values.includes(88), `the first tab's score is still there (${JSON.stringify(both)})`);
ok(values.includes(7), "and so is the second tab's");

console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
