import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
import { TEST_KEYS, fakeSupabase, linkParam } from "./fakesupa.mjs";
const BASE = "http://localhost:4403/App/";
const HOST = "https://fake.supabase.co";
const ROOM = "77777777-8888-4999-8aaa-bbbbbbbbbbbb";
const CFG = linkParam({ url: HOST, anonKey: "anon", roomId: ROOM }, "view");
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ FAIL: " + m); } };

/**
 * The Notes column: the day's exceptions, beside the children.
 *
 * A meeting is not a child's lesson and does not belong in anybody's
 * column, so it gets a column of its own — after the last child and
 * before the right-hand clock on the board. It is written on the
 * Program Schedule and read on the wall.
 *
 * Notes live on a DATE and never on the default week: an IEP meeting
 * next Thursday must not come back every Thursday after that.
 */
const TODAY = "2026-09-16"; // a Wednesday
const T = { sped: 0, genEd: 0, genEdNS: 0, speech: 0, ot: 0, pt: 0, extra: 0 };

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" });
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

await page.goto(`${BASE}#/schedule`);
await page.waitForTimeout(1500);

console.log("— The column is there, after the last child —");
{
  const heads = await page.locator("[data-schedule-grid] thead th").allInnerTexts();
  ok(heads[heads.length - 1].startsWith("Notes"),
     `Notes is the last column, past the children (${heads.map(h => h.split("\n")[0]).join(" | ")})`);
}

console.log("— On the default week it says where notes live —");
{
  const text = await page.locator("[data-schedule-grid] tbody").innerText();
  ok(/specific date/i.test(text),
     "the column explains itself rather than offering cells that save nowhere");
  ok(await page.locator("[data-note-cell]").count() === 0,
     "and there is nothing to click");
}

console.log("— On a date, a note can be written —");
await page.locator('button:text-is("Specific date")').click();
await page.waitForTimeout(500);
await page.locator('input[type="date"]').fill(TODAY);
await page.waitForTimeout(600);
ok(await page.locator("[data-note-cell]").count() === 28,
   "every slot offers a note cell");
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
  ok(await cells.count() === 1, "one cell for the whole meeting");
  ok(await cells.first().getAttribute("rowspan") === "4", "spanning its four slots");
  const text = await cells.first().innerText();
  ok(/IEP meeting/.test(text), "showing the words");
  // innerText applies text-transform, and the names are set in small
  // caps on this cell — so compare case-insensitively.
  ok(/dee/i.test(text) && /rae/i.test(text), "and naming who is in it");
  ok(await page.locator("[data-note-cell]").count() === 25,
     "the slots it covers stop offering empty cells (28 − 4 + 1 clickable)");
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
ok(await page.locator("[data-note-id]").count() === 1, "still there after a reload");

console.log("— Today's notes reach the board —");
await page.getByRole("button", { name: /Push schedule/ }).click();
await page.waitForTimeout(1500);
{
  const room = db.all().find((r) => r.state?.schedule);
  const pushed = room?.state?.schedule?.notes ?? [];
  ok(pushed.length === 1, `the push carries the note (${pushed.length})`);
  ok(pushed[0]?.time === "9:45-10:45", `as a time range (${pushed[0]?.time})`);
  ok(pushed[0]?.who?.join() === "Dee,Rae",
     "with the adults by NAME — a board has no staff list to look an id up in");
}

const screen = await ctx.newPage();
screen.on("pageerror", (e) => console.log("PAGEERROR(board):", e.message));
await screen.goto(`${BASE}#/board?c=${CFG}`);
await screen.waitForTimeout(2500);
{
  const heads = await screen.locator("thead th").allInnerTexts();
  ok(heads.join("|").includes("Notes"), "the board grows a Notes column");
  ok(heads[heads.length - 1] === "Time" && heads[heads.length - 2] === "Notes",
     `sitting after the children and before the right-hand clock (${heads.join(" | ")})`);
  const cell = screen.locator("[data-note]");
  ok(await cell.count() === 1, "with the note in it");
  ok(/Rm 4/.test(await cell.innerText()), "reading what the teacher typed");
  ok(/Dee/.test(await cell.innerText()), "and naming who is in it");
}

console.log("— No notes, no column —");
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
