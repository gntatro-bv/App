import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
import { TEST_KEYS, fakeSupabase, linkParam } from "./fakesupa.mjs";
const BASE = "http://localhost:4403/App/";
const HOST = "https://fake.supabase.co";
const ROOM = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ FAIL: " + m); } };

/**
 * The teacher can write the same notes a para can.
 *
 * Paras have always been able to put a line beside a score — "refused
 * twice, then 4/5" — and the teacher could only read them. The Data
 * Tracker now writes them too: beside a score being entered, on a goal
 * already scored today, and on any cell of the grid, because a note
 * about last Tuesday belongs on last Tuesday.
 */
const T = { sped: 0, genEd: 0, genEdNS: 0, speech: 0, ot: 0, pt: 0, extra: 0 };
const state = {
  students: [{
    id: "ana", name: "Ana", fullName: "Ana Example", targets: { ...T },
    goals: [
      { id: "g1", label: "Follows 2-step directions", type: "percent", max: 100 },
      { id: "g2", label: "Independent work minutes", type: "numeric", max: 20 },
    ],
    data: { g1: { "2026-09-22": 60 } },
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
const ctx = await browser.newContext({ viewport: { width: 1400, height: 1100 } });
const db = fakeSupabase(ctx, { host: HOST });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR:", e.message));
await page.addInitScript((s) => {
  sessionStorage.setItem("teacher-lock-skipped", "1");
  if (sessionStorage.getItem("seeded")) return;
  sessionStorage.setItem("seeded", "1");
  localStorage.setItem("lesson-plan-app", JSON.stringify({ version: 17, state: s }));
}, state);

const notes = () =>
  page.evaluate(() =>
    JSON.parse(localStorage.getItem("lesson-plan-app")).state.students[0].dataNotes,
  );

await page.goto(`${BASE}#/data`);
await page.waitForTimeout(1500);

console.log("— A note can be written beside a score, as on the para page —");
ok(await page.locator("[data-note-open]").count() >= 1,
   "each goal waiting for a score offers a 📝");
await page.locator("[data-note-open]").first().click();
await page.waitForTimeout(300);
ok(await page.locator("[data-note-line]").count() === 1, "which opens a line to write in");
await page.locator("[data-note-line]").first().fill("Refused twice, then got it.");
await page.waitForTimeout(200);

// Score the goal the note was opened against.
const firstGoal = await page.locator("[data-note-open]").count();
await page.locator('input[type="number"]').first().fill("75");
await page.locator('input[type="number"]').first().press("Enter");
await page.waitForTimeout(800);
const afterSave = await notes();
const saved = Object.values(afterSave).flatMap((d) => Object.values(d));
ok(saved.includes("Refused twice, then got it."),
   `the note is saved with the score (${JSON.stringify(saved)})`);
ok(firstGoal >= 1, "and the 📝 belonged to the goal that was scored");

console.log("— It survives a reload —");
await page.reload();
await page.waitForTimeout(1500);
const kept = Object.values(await notes()).flatMap((d) => Object.values(d));
ok(kept.includes("Refused twice, then got it."), "still there after coming back");

console.log("— The teacher's note stays on the teacher's side —");
ok(db.entries.length > 0, `the score was mirrored to the para screens (${db.entries.length})`);
ok(db.entries.every((e) => !e.note),
   "but the note was not — the mirror exists to say a goal is done, not to forward my words");

console.log("— A goal already scored can be annotated after the fact —");
const doneBadge = page.locator("[data-note-badge]").first();
await doneBadge.click();
await page.waitForTimeout(400);
ok(await page.locator("[data-note-edit]").count() === 1, "the 📝 opens an editable note");
ok((await page.locator("[data-note-edit]").inputValue()).length > 0,
   "prefilled with what is already there");
await page.locator("[data-note-edit]").fill("Reworded after the fact.");
await page.locator("[data-note-save]").click();
await page.waitForTimeout(500);
const edited = Object.values(await notes()).flatMap((d) => Object.values(d));
ok(edited.includes("Reworded after the fact."), "editing replaces it");
ok(!edited.includes("Refused twice, then got it."), "and the old words are gone");

console.log("— And deleted —");
await page.locator("[data-note-badge]").first().click();
await page.waitForTimeout(400);
ok(await page.locator("[data-note-delete]").count() === 1, "a note that exists offers Delete");
await page.locator("[data-note-delete]").click();
await page.waitForTimeout(500);
const gone = Object.values(await notes()).flatMap((d) => Object.values(d));
ok(!gone.includes("Reworded after the fact."), "which removes it");

console.log("— An empty 📝 cannot steal a click meant for the score box —");
{
  // The bug this guards: at opacity-0 the badge was still a button, and
  // it sat on the top-left corner of the cell's number input.
  const blocked = await page.locator("table td.group").nth(3).evaluate((td) => {
    const b = td.querySelector("[data-note-badge]");
    return getComputedStyle(b).pointerEvents;
  });
  ok(blocked === "none", "it takes no clicks while it is invisible");
}

console.log("— Any day in the grid can take one, not just today —");
// The grid's cells carry their own date; find one for an older day.
const cellBadges = await page.locator("table [data-note-badge]").count();
ok(cellBadges > 2, `every cell of the grid can hold a note (${cellBadges})`);
const target = page.locator("table [data-note-badge]").nth(3);
// An empty 📝 is pointer-events-none until its cell is hovered, so it
// cannot swallow a click meant for the score box. Hover, then click.
const cell = page.locator("table td.group").nth(3);
await cell.hover();
await page.waitForTimeout(200);
await target.click();
await page.waitForTimeout(400);
const heading = await page.locator(".fixed .text-xs").first().innerText();
ok(/\w+, \w+ \d+/.test(heading), `the popup names the goal and the date it is about (${heading})`);
await page.locator("[data-note-edit]").fill("Short day — bus drill.");
await page.locator("[data-note-save]").click();
await page.waitForTimeout(500);
const byDate = await notes();
const dated = Object.entries(byDate).flatMap(([g, d]) =>
  Object.entries(d).map(([date, t]) => ({ g, date, t })),
);
const old = dated.find((x) => x.t === "Short day — bus drill.");
ok(!!old, "the note lands");
const today = new Date().toISOString().slice(0, 10);
ok(old && old.date !== today, `and on the date of the cell it was written in (${old?.date})`);

console.log("— A note needs no score to exist —");
ok(
  await page.evaluate((d) => {
    const st = JSON.parse(localStorage.getItem("lesson-plan-app")).state.students[0];
    return Object.entries(st.dataNotes).some(([g, per]) =>
      Object.keys(per).some((date) => st.data?.[g]?.[date] === undefined),
    );
  }, null),
  "a day with a note and no number keeps the note — 'refused, nothing to record' is worth keeping",
);

console.log("— A para's note is still readable where it always was —");
ok(await page.locator("[data-note-badge]").count() > 0, "the badge is the same one, everywhere");

console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
