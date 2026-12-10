import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
import { TEST_KEYS, fakeSupabase, linkParam } from "./fakesupa.mjs";
const BASE = "http://localhost:4403/App/";
const HOST = "https://fake.supabase.co";
const ROOM = "77777777-8888-4999-8aaa-bbbbbbbbbbbb";
const CFG = linkParam({ url: HOST, anonKey: "anon", roomId: ROOM }, "view");
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ FAIL: " + m); } };

/**
 * The Notes column, beside the children.
 *
 * A meeting is not a child's lesson and does not belong in anybody's
 * column, so it gets a column of its own — after the last child and
 * before the right-hand clock on the board. It is written on the
 * Program Schedule and read on the wall.
 *
 * Two kinds. A note on the DEFAULT WEEK happens every week on that
 * weekday — the Wednesday staff meeting. A note on a DATE is the
 * exception: this Thursday, not every Thursday. A real Wednesday shows
 * both, and where they overlap the date wins.
 */
const TODAY = "2026-09-16"; // a Wednesday
const T = { sped: 0, genEd: 0, genEdNS: 0, speech: 0, ot: 0, pt: 0, extra: 0 };

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1500, height: 1000 } });
const db = fakeSupabase(ctx, { host: HOST });
await ctx.clock.install({ time: new Date(`${TODAY}T09:30:00`) });

const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR:", e.message));
await page.addInitScript(([host, room, keys]) => {
  sessionStorage.setItem("teacher-lock-skipped", "1");
  if (sessionStorage.getItem("seeded")) return;
  sessionStorage.setItem("seeded", "1");
  const blank = () => Array(28).fill(null);
  const kid = (id, name) => ({
    id, name, fullName: name, goals: [], data: {}, dataBy: {},
    dataTrials: {}, dataNotes: {},
    targets: { sped: 0, genEd: 0, genEdNS: 0, speech: 0, ot: 0, pt: 0, extra: 0 },
  });
  const rows = { a: blank(), b: blank() };
  for (let i = 2; i <= 6; i++)
    rows.a[i] = { activity: "Math", service: "sped", staffId: "p1" };
  const days = ["mon", "tue", "wed", "thu", "fri"];
  localStorage.setItem("lesson-plan-app", JSON.stringify({ version: 24, state: {
    syncConfig: { url: host, anonKey: "anon", roomId: room, pin: "1234", ...keys },
    students: [kid("a", "Avery"), kid("b", "Bo")],
    staff: [
      { id: "t", name: "Teacher", color: "#d9c9a8", isTeacher: true, active: true },
      { id: "p1", name: "Dee", color: "#c7b8f0", active: true },
      { id: "p2", name: "Rae", color: "#a8d9c9", active: true },
    ],
    masterSchedule: Object.fromEntries(days.map((d) => [d, JSON.parse(JSON.stringify(rows))])),
    scheduleOverrides: {}, scheduleNotes: {},
    staffTime: Object.fromEntries(days.map((d) => [d, {}])),
    plans: [], buses: [],
  }}));
}, [HOST, ROOM, TEST_KEYS]);

const stored = () =>
  page.evaluate(() =>
    JSON.parse(localStorage.getItem("lesson-plan-app")).state.scheduleNotes);
const weekly = () =>
  page.evaluate(() =>
    JSON.parse(localStorage.getItem("lesson-plan-app")).state.weekNotes);

await page.goto(`${BASE}#/schedule`);
await page.waitForTimeout(1500);

console.log("— The column is there, after the last child —");
{
  const heads = await page.locator("[data-schedule-grid] thead th").allInnerTexts();
  ok(heads[heads.length - 1].startsWith("Notes"),
     `Notes is the last column, past the children (${heads.map(h => h.split("\n")[0]).join(" | ")})`);
}

console.log("— The default week takes the standing ones —");
await page.locator('[data-day-tab="wed"]').click();
await page.waitForTimeout(400);
ok(await page.locator("[data-note-cell]").count() === 28,
   "every slot offers a cell on the default week too");
await page.locator('[data-note-cell="24"]').click();
await page.waitForTimeout(400);
ok(/Every Wednesday/i.test(await page.locator("[data-note-editor]").innerText()),
   "and the editor says so, because there is no other answer here");
ok(await page.locator("[data-note-every]").count() === 0,
   "so it does not ask — a choice with one answer is not a choice");
await page.locator("[data-note-text]").fill("Staff meeting");
await page.locator("[data-note-until]").selectOption({ index: 2 });
await page.locator('[data-note-who="p1"]').click();
await page.locator("[data-note-save]").click();
await page.waitForTimeout(600);
{
  const w = await weekly();
  ok(w.wed?.length === 1, "it is filed against the weekday, not a date");
  ok(w.wed[0].from === 24 && w.wed[0].to === 26, "with the slots it covers");
  ok(Object.keys(await stored()).length === 0, "and no date gained a note");
}
ok(await page.locator('[data-note-every="1"]').count() === 1,
   "the cell is marked as a standing one");

console.log("— And only on its own weekday —");
await page.locator('[data-day-tab="thu"]').click();
await page.waitForTimeout(400);
ok(await page.locator("[data-note-id]").count() === 0,
   "Thursday is clean — a Wednesday meeting is not every day");
await page.locator('[data-day-tab="mon"]').click();
await page.waitForTimeout(400);

console.log("— On a date, a note can be written —");
await page.locator('button:text-is("Specific date")').click();
await page.waitForTimeout(500);
await page.locator('input[type="date"]').fill(TODAY);
await page.waitForTimeout(600);
ok(await page.locator("[data-note-cell]").count() === 26,
   "every free slot offers a note cell, the standing one taking three of them");
ok(await page.locator('[data-note-every="1"]').count() === 1,
   "and the Wednesday staff meeting already shows, because this date IS a Wednesday");
await page.locator('[data-note-cell="4"]').click();
await page.waitForTimeout(400);
ok(await page.locator("[data-note-editor]").count() === 1, "clicking one opens the editor");
ok(/9:45/.test(await page.locator("[data-note-editor]").innerText()),
   "which names the time it is about");
await page.locator("[data-note-text]").fill("IEP meeting — Rm 12");
await page.locator("[data-note-until]").selectOption({ index: 3 });
await page.locator('[data-note-who="p1"]').click();
await page.locator('[data-note-who="p2"]').click();
await page.locator("[data-note-save]").click();
await page.waitForTimeout(600);
{
  const notes = (await stored())[TODAY];
  ok(notes?.length === 1, "it is stored against that date");
  ok(notes[0].text === "IEP meeting — Rm 12", "with the words");
  ok(notes[0].from === 4 && notes[0].to === 7, "and the slots it covers");
  ok(notes[0].staffIds.join() === "p1,p2", "and the adults in it");
}

console.log("— It is one merged cell, not four —");
{
  const cells = page.locator("[data-note-id]");
  ok(await cells.count() === 2, "the date's own note and the standing one");
  ok(await cells.first().getAttribute("rowspan") === "4", "spanning its four slots");
  const text = await cells.first().innerText();
  ok(/IEP meeting/.test(text), "showing the words");
  ok(!/↻/.test(text), "with no ↻ — this one is not a standing note");
  // innerText applies text-transform, and the names are set in small
  // caps on this cell — so compare case-insensitively.
  ok(/dee/i.test(text) && /rae/i.test(text), "and naming who is in it");
  ok(await page.locator("[data-note-cell]").count() === 23,
     "the slots the two of them cover stop offering empty cells");
}

console.log("— A note belongs to its date and no other —");
await page.locator('input[type="date"]').fill("2026-09-17");
await page.waitForTimeout(600);
ok(await page.locator("[data-note-id]").count() === 0,
   "the next day is clean — a meeting is not a weekly commitment");
await page.locator('button:text-is("Default week")').click();
await page.waitForTimeout(500);
ok(await page.locator("[data-note-id]").count() === 0,
   "and the default week never had it");

console.log("— Editing and removing —");
await page.locator('button:text-is("Specific date")').click();
await page.waitForTimeout(400);
await page.locator('input[type="date"]').fill(TODAY);
await page.waitForTimeout(600);
await page.locator("[data-note-id]").first().click();
await page.waitForTimeout(400);
ok(await page.locator("[data-note-text]").inputValue() === "IEP meeting — Rm 12",
   "re-opening a note loads what it says");
ok(await page.locator("[data-note-remove]").count() === 1,
   "an existing note offers Remove; a new one has nothing to remove");
await page.locator("[data-note-text]").fill("IEP meeting — moved to Rm 4");
await page.locator("[data-note-save]").click();
await page.waitForTimeout(600);
{
  const notes = (await stored())[TODAY];
  ok(notes.length === 1, "editing changes the note rather than adding a second");
  ok(/Rm 4/.test(notes[0].text), "and it took the new words");
}

console.log("— It survives a reload —");
await page.reload();
await page.waitForTimeout(1500);
await page.locator('button:text-is("Specific date")').click();
await page.waitForTimeout(400);
await page.locator('input[type="date"]').fill(TODAY);
await page.waitForTimeout(600);
ok(await page.locator('[data-note-every="1"]').count() === 1,
   "the standing note is still there after a reload");
ok(await page.locator("[data-note-id]").count() === 2,
   "and so is the date's own, side by side in the one column");

console.log("— Today's notes reach the board —");
await page.getByRole("button", { name: /Push schedule/ }).click();
await page.waitForTimeout(1500);
{
  const room = db.all().find((r) => r.state?.schedule);
  const pushed = room?.state?.schedule?.notes ?? [];
  ok(pushed.length === 2, `the push carries both of today's notes (${pushed.length})`);
  ok(pushed[0]?.time === "9:45-10:45", `the date's own, as a time range (${pushed[0]?.time})`);
  ok(/Staff meeting/.test(pushed[1]?.text ?? ""),
     "and the standing one for today's weekday, which a board cannot work out for itself");
  ok(pushed.every((n) => !("every" in n)),
     "the board is told what happens today, not how it got on the list");
  ok(pushed[0]?.who?.join() === "Dee,Rae",
     "with the adults by NAME — a board has no staff list to look an id up in");
}

const screen = await ctx.newPage();
// A wall, not a laptop. The standing note runs the day out to 3pm, and
// on a short screen the board drops every second line — staff names
// included — which is the right call there and the wrong one for a
// test about whether the names travelled.
await screen.setViewportSize({ width: 1500, height: 1500 });
screen.on("pageerror", (e) => console.log("PAGEERROR(board):", e.message));
await screen.goto(`${BASE}#/board?c=${CFG}`);
await screen.waitForTimeout(2500);
{
  const heads = await screen.locator("thead th").allInnerTexts();
  ok(heads.join("|").includes("Notes"), "the board grows a Notes column");
  ok(heads[heads.length - 1] === "Time" && heads[heads.length - 2] === "Notes",
     `sitting after the children and before the right-hand clock (${heads.join(" | ")})`);
  const cells2 = screen.locator("[data-note]");
  ok(await cells2.count() === 2, "with both of today's notes in it");
  const all = (await cells2.allInnerTexts()).join(" | ");
  ok(/Rm 4/.test(all), "reading what the teacher typed");
  // A note's adults are a SECOND line, and a long board drops every
  // second line rather than its size — the right call on a wall, and
  // one this suite must not pin down. So the question is whether a
  // note behaves like a block: if blocks are showing their adult, the
  // note shows its people too. That the names travelled at all is the
  // push assertion above, which does not depend on the fitting.
  const subsShown = await screen.evaluate(
    () => document.querySelectorAll("tbody td .opacity-80").length > 0);
  ok(!subsShown || /dee/i.test(all),
     subsShown
       ? `and naming who is in it (${all})`
       : "and its people follow the same rule as a block's adult — dropped together on a long day");
  ok(/Staff meeting/.test(all), "and the standing one beside it");
}

console.log("— Switching a note from one date to every week moves it —");
await page.locator('[data-note-cell="12"]').click();
await page.waitForTimeout(400);
await page.locator("[data-note-text]").fill("Reading buddies");
await page.locator("[data-note-save]").click();
await page.waitForTimeout(600);
ok((await stored())[TODAY].length === 2, "it starts as this date's own");
await page.locator('[data-note-cell="12"]').click();
await page.waitForTimeout(400);
await page.locator('[data-note-every="every"]').click();
await page.locator("[data-note-save]").click();
await page.waitForTimeout(600);
ok((await stored())[TODAY].length === 1,
   "switching to every week takes it OUT of the date's list");
ok((await weekly()).wed.length === 2,
   "and puts it in the weekday's, so it is not drawn twice on the day it was changed");
await page.locator('[data-note-cell="12"]').click();
await page.waitForTimeout(400);
await page.locator("[data-note-remove]").click();
await page.waitForTimeout(500);
ok((await weekly()).wed.length === 1, "and Remove takes it off the weekday it moved to");

console.log("— A note on the date wins where the two overlap —");
await page.locator('[data-note-cell="24"]').click();
await page.waitForTimeout(400);
ok(/Every Wednesday/i.test(await page.locator("[data-note-editor]").innerText()),
   "clicking a standing note opens the standing note");
await page.locator("[data-note-cancel]").click();
await page.waitForTimeout(300);
await page.locator('[data-note-cell="23"]').click();
await page.waitForTimeout(400);
await page.locator("[data-note-text]").fill("Meeting moved — gym");
await page.locator("[data-note-until]").selectOption({ index: 3 });
await page.locator("[data-note-save]").click();
await page.waitForTimeout(700);
{
  const texts = (await page.locator("[data-note-id]").allInnerTexts()).join(" | ");
  ok(/Meeting moved/.test(texts), "the date's note is drawn");
  ok(!/Staff meeting/.test(texts),
     "and the standing one it covers is not — a note written on one Wednesday is what happens INSTEAD");
  ok((await weekly()).wed.length === 1,
     "while the standing note itself is untouched on the weekday");
}
await page.locator('[data-note-cell="23"]').click();
await page.waitForTimeout(400);
await page.locator("[data-note-remove]").click();
await page.waitForTimeout(600);
ok(await page.locator('[data-note-every="1"]').count() === 1,
   "and it comes back the moment the exception is removed");

console.log("— No notes, no column —");
await page.evaluate(() => {
  const p = JSON.parse(localStorage.getItem("lesson-plan-app"));
  p.state.weekNotes = {};
  localStorage.setItem("lesson-plan-app", JSON.stringify(p));
});
await page.reload();
await page.waitForTimeout(1500);
await page.locator('button:text-is("Specific date")').click();
await page.waitForTimeout(400);
await page.locator('input[type="date"]').fill(TODAY);
await page.waitForTimeout(700);
await page.locator("[data-note-id]").first().click();
await page.waitForTimeout(400);
await page.locator("[data-note-remove]").click();
await page.waitForTimeout(500);
ok(Object.keys(await stored()).length === 0,
   "removing the last note on a date drops the date rather than leaving an empty list");
await page.getByRole("button", { name: /Push schedule/ }).click();
await page.waitForTimeout(1500);
await screen.reload();
await screen.waitForTimeout(2500);
{
  const heads = await screen.locator("thead th").allInnerTexts();
  ok(!heads.join("|").includes("Notes"),
     "an empty Notes column is wall width spent on nothing, so it goes");
  ok(await screen.locator("[data-note]").count() === 0, "and nothing is drawn");
}

console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
