import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
const BASE = "http://localhost:4403/App/";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ FAIL: " + m); } };

/**
 * Locking a block while the week is being built.
 *
 * The lock is a field on the toolbar, set where the adult, the location
 * and the days are set: a 🔒 tick on the cell editor, and a three-state
 * 🔒/🔓 chip on the bulk bar. A lock is a statement that one block is
 * settled, and nothing may then overwrite it — not a paint stroke, not
 * an erase, not a five-day stamp, not a whole-day copy, not a copy onto
 * another student — and every bulk operation that declines to touch one
 * SAYS SO, because a stamp that quietly did less than it was asked to
 * is how a schedule ends up not matching what the teacher believes it
 * says.
 */
const T = { sped: 0, genEd: 0, genEdNS: 0, speech: 0, ot: 0, pt: 0, extra: 0 };
const blank = () => Array(28).fill(null);
const cell = (activity, service = "sped", staffId = "tatro") => ({ activity, service, staffId });

// Ana has a settled Morning Meeting in slot 0 and a Math block over
// slots 2-3; Ben has a Reading block in slot 0.
const monAna = blank();
monAna[0] = cell("Morning Meeting");
monAna[2] = cell("Math");
monAna[3] = cell("Math");
const monBen = blank();
monBen[0] = cell("Reading");

const state = {
  students: [
    { id: "ana", name: "Ana", fullName: "Ana Example", targets: { ...T }, goals: [], data: {}, dataBy: {}, dataTrials: {}, dataNotes: {} },
    { id: "ben", name: "Ben", fullName: "Ben Example", targets: { ...T }, goals: [], data: {}, dataBy: {}, dataTrials: {}, dataNotes: {} },
  ],
  masterSchedule: { mon: { ana: monAna, ben: monBen }, tue: {}, wed: {}, thu: {}, fri: {} },
  scheduleOverrides: {},
  staff: [{ id: "tatro", name: "Mr. Tatro", color: "#faca9c", isTeacher: true, active: true }],
  staffTime: { mon: {}, tue: {}, wed: {}, thu: {}, fri: {} },
  plans: [], buses: [],
};

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" });
const ctx = await browser.newContext({ viewport: { width: 1500, height: 1100 } });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR:", e.message));
await page.addInitScript((s) => {
  sessionStorage.setItem("teacher-lock-skipped", "1");
  if (sessionStorage.getItem("seeded")) return;
  sessionStorage.setItem("seeded", "1");
  localStorage.setItem("lesson-plan-app", JSON.stringify({ version: 24, state: s }));
}, state);

const sched = () =>
  page.evaluate(() => JSON.parse(localStorage.getItem("lesson-plan-app")).state.masterSchedule);
const at = async (day, sid, slot) => (await sched())[day]?.[sid]?.[slot] ?? null;
const cellOf = (sid, slot) => page.locator(`[data-cell="${sid}:${slot}"]`);
const note = () => page.locator("[data-skip-note]");

const editor = () => page.locator("[data-cell-editor]");
const editLock = () => page.locator("[data-edit-lock]");

/** Open a cell, set the 🔒 tick to `on`, and Apply. */
const setLock = async (sid, slot, on) => {
  await cellOf(sid, slot).click();
  await page.waitForTimeout(350);
  if ((await editLock().isChecked()) !== on) await editLock().setChecked(on);
  await page.waitForTimeout(150);
  await editor().locator('button:text-is("Apply")').click();
  await page.waitForTimeout(500);
};

await page.goto(`${BASE}#/schedule`);
await page.waitForTimeout(1500);
// The grid opens on TODAY's tab, so the fixture's day has to be chosen
// rather than assumed — this suite used to pass only on a Monday.
await page.locator('[data-day-tab="mon"]').click();
await page.waitForTimeout(400);

console.log("— The lock is a tick on the cell editor, beside the adult and the location —");
await cellOf("ana", 2).click();
await page.waitForTimeout(400);
ok(await editor().count() === 1, "clicking a cell opens the editor, as it always did");
ok(await editLock().count() === 1, "and it offers 🔒 Locked, next to 📋 Needs plan");
ok((await editLock().isChecked()) === false, "unticked on a block that is not settled");
await editLock().check();
await editor().locator('button:text-is("Apply")').click();
await page.waitForTimeout(600);
ok((await at("mon", "ana", 2))?.locked === true, "ticking it and applying locks the cell");
ok((await at("mon", "ana", 3))?.locked === true,
   "and the rest of the block — a teacher settles \"Math, 9:30 to 10:00\", not one rung");
ok((await at("mon", "ana", 0))?.locked !== true, "a different block at a different time is left alone");
ok(await cellOf("ana", 2).locator("text=🔒").count() >= 1, "the cell wears a 🔒 so it can be seen at a glance");
ok(await cellOf("ana", 2).getAttribute("data-locked") === "1", "and is marked as locked in the grid");

console.log("— Re-opening a locked block shows the tick —");
await cellOf("ana", 3).click();
await page.waitForTimeout(400);
ok((await editLock().isChecked()) === true, "the box is ticked, so the state is never a guess");

console.log("— Apply on a block still ticked is refused, and says so —");
await editor().locator('input[placeholder^="Activity"]').fill("Something else");
await editor().locator('button:text-is("Apply")').click();
await page.waitForTimeout(500);
ok((await at("mon", "ana", 3))?.activity === "Math", "the block keeps what it had");
ok(await note().count() === 1, "and an amber line says what was refused");
ok((await note().textContent()).includes("Mon"), "naming the day");
ok((await note().textContent()).includes("Ana"), "and the child");

console.log("— The line can be dismissed —");
await note().locator("button").click();
await page.waitForTimeout(250);
ok(await note().count() === 0, "✕ puts it away");

console.log("— Clearing the tick in the same press is how a settled block is edited —");
await cellOf("ana", 2).click();
await page.waitForTimeout(400);
await editLock().uncheck();
await editor().locator('input[placeholder^="Activity"]').fill("Writing");
await editor().locator('button:text-is("Apply")').click();
await page.waitForTimeout(600);
ok((await at("mon", "ana", 2))?.activity === "Writing", "the change lands");
ok((await at("mon", "ana", 2))?.locked !== true, "and the block is no longer locked");
ok((await at("mon", "ana", 3))?.locked !== true, "all of it");

console.log("— The paint brush goes round a locked block —");
await setLock("ana", 2, true);
ok((await at("mon", "ana", 2))?.locked === true, "Writing is settled again");
await page.locator('[data-tool="paint"]').click();
await page.waitForTimeout(300);
await page.locator('input[placeholder^="Activity"]').first().fill("Painted");
await page.waitForTimeout(200);
// Drag down the column, across the locked block and out the other side.
const box1 = await cellOf("ana", 1).boundingBox();
const box4 = await cellOf("ana", 4).boundingBox();
await page.mouse.move(box1.x + box1.width / 2, box1.y + box1.height / 2);
await page.mouse.down();
for (let y = box1.y; y <= box4.y + box4.height; y += 8)
  await page.mouse.move(box1.x + box1.width / 2, y);
await page.mouse.up();
await page.waitForTimeout(600);
ok((await at("mon", "ana", 1))?.activity === "Painted", "the stroke paints the slot above");
ok((await at("mon", "ana", 4))?.activity === "Painted", "and the slot below");
ok((await at("mon", "ana", 2))?.activity === "Writing", "the locked block keeps what it had");
ok(await note().count() === 1, "and one line for the whole stroke says so");
ok(/1 locked cell was/.test(await note().textContent()),
   "counting the cells it crossed, not the times it refused");

console.log("— The eraser does too —");
await page.locator('[data-tool="erase"]').click();
await page.waitForTimeout(300);
await cellOf("ana", 2).click();
await page.waitForTimeout(500);
ok((await at("mon", "ana", 2))?.activity === "Writing", "erasing a locked cell leaves it alone");
await page.locator('[data-tool="select"]').click();
await page.waitForTimeout(300);

console.log("— And the lock is part of the schedule, not of the screen —");
await page.reload();
await page.waitForTimeout(1200);
await page.locator('[data-day-tab="mon"]').click();
await page.waitForTimeout(400);
ok((await at("mon", "ana", 2))?.locked === true, "the lock survives a reload");

console.log("— A five-day stamp skips the locked day and reports it —");
await page.locator('[data-day-tab="tue"]').click();
await page.waitForTimeout(400);
await cellOf("ana", 0).click();
await page.waitForTimeout(350);
await editor().locator('input[placeholder^="Activity"]').fill("Soft Start");
await editLock().check();
await editor().locator('button:text-is("Apply")').click();
await page.waitForTimeout(600);
ok((await at("tue", "ana", 0))?.activity === "Soft Start", "Tuesday 8:40 is written");
ok((await at("tue", "ana", 0))?.locked === true, "and locked in the same press");

await page.locator('[data-day-tab="mon"]').click();
await page.waitForTimeout(400);
await cellOf("ana", 0).click();
await page.waitForTimeout(350);
await editor().locator('input[placeholder^="Activity"]').fill("Morning Meeting");
for (const d of ["tue", "wed", "thu", "fri"])
  await editor().locator(`[data-day-chip="${d}"]`).click();
await editor().locator('button:text-is("Apply")').click();
await page.waitForTimeout(800);
ok((await at("wed", "ana", 0))?.activity === "Morning Meeting", "Wednesday took the stamp");
ok((await at("fri", "ana", 0))?.activity === "Morning Meeting", "so did Friday");
ok((await at("tue", "ana", 0))?.activity === "Soft Start", "Tuesday kept what the teacher settled");
ok(await note().count() === 1, "and the stamp says it did not do everything");
ok((await note().textContent()).includes("Tue"), "naming the day it skipped");
ok(/1 locked cell was/.test(await note().textContent()), "counting cells, not refusals");
ok((await at("tue", "ana", 0))?.locked === true, "Tuesday is still locked afterwards");
ok((await at("wed", "ana", 0))?.locked !== true,
   "but the lock did not ride along with the copy — a lock is placed, not inherited");

console.log("— A whole-day copy honours locks —");
await page.locator('button:text-is("⧉ Copy Monday to…")').click();
await page.waitForTimeout(300);
await page.locator('[data-copy-day-panel] [data-day-chip="tue"]').click();
await page.waitForTimeout(200);
page.once("dialog", (d) => d.accept());
await page.locator('[data-copy-day-panel] button:text-is("Copy day")').click();
await page.waitForTimeout(800);
ok((await at("tue", "ana", 0))?.activity === "Soft Start",
   "the locked cell survives a copy that replaces the whole day");
ok((await at("tue", "ana", 2))?.activity === "Writing", "the rest of the day came across");
ok((await at("tue", "ana", 2))?.locked !== true, "without carrying Monday's lock");
ok(await note().count() === 1, "and the copy reports the cell it left alone");

console.log("— Copying one student onto another honours the target's locks —");
await setLock("ben", 0, true);
ok((await at("mon", "ben", 0))?.locked === true, "Ben's Reading block is locked");
await page.locator('button:has-text("Copy a student")').first().click();
await page.waitForTimeout(400);
ok(await page.locator("[data-copy-student-panel]").count() === 1, "the student-copy panel opens");
await page.locator('[data-copy-student-panel] button:has-text("just Monday")').click();
await page.waitForTimeout(200);
await page.locator('[data-copy-student-panel] button:text-is("Ben")').click();
await page.waitForTimeout(200);
page.once("dialog", (d) => d.accept());
await page.locator('[data-copy-student-panel] button:has-text("Copy to")').click();
await page.waitForTimeout(800);
ok((await at("mon", "ben", 0))?.activity === "Reading", "Ben keeps the block he locked");
ok((await at("mon", "ben", 2))?.activity === "Writing", "and takes Ana's block, which he had not locked");
ok(await note().count() === 1, "and the copy says what it refused");

console.log("— The bulk bar carries the same field, as a chip —");
// Ana's 8:40 is unlocked; drag a box over the top of her column.
const a0 = await cellOf("ana", 0).boundingBox();
const a5 = await cellOf("ana", 5).boundingBox();
const dragColumn = async () => {
  await page.mouse.move(a0.x + a0.width / 2, a0.y + a0.height / 2);
  await page.mouse.down();
  for (let y = a0.y; y <= a5.y + a5.height; y += 8)
    await page.mouse.move(a0.x + a0.width / 2, y);
  await page.mouse.up();
  await page.waitForTimeout(500);
};
await dragColumn();
ok(await page.locator("[data-range-editor]").count() === 1, "the bulk bar opens");
ok(await page.locator('[data-range-lock="on"]').count() === 1, "and it offers 🔒 Lock");
ok(await page.locator('[data-range-lock="off"]').count() === 1, "and 🔓 Unlock");

console.log("— It leaves locked blocks alone unless told otherwise —");
await page.locator('[data-range-editor] input[placeholder^="Name"]').fill("Centers");
await page.locator('[data-range-editor] button:has-text("Apply to")').click();
await page.waitForTimeout(700);
ok((await at("mon", "ana", 5))?.activity === "Centers", "the unlocked cells take it");
ok((await at("mon", "ana", 2))?.activity === "Writing",
   "and the locked one keeps what the teacher settled");
ok(await note().count() === 1, "with a line saying which cell was left out");
ok((await at("mon", "ana", 0))?.locked !== true,
   "leaving the chip on — does not lock what it touched, either");

console.log("— 🔒 locks exactly the rectangle that was dragged —");
await dragColumn();
await page.locator('[data-range-lock="on"]').click();
await page.locator('[data-range-editor] button:has-text("Apply to")').click();
await page.waitForTimeout(800);
ok((await at("mon", "ana", 0))?.locked === true, "the top of the selection is locked");
ok((await at("mon", "ana", 5))?.locked === true, "and the bottom");
ok((await at("mon", "ana", 6))?.locked !== true,
   "but not the slot below it — the rectangle is the intent, so it does not walk out to a block's ends");

console.log("— 🔓 is the one thing a locked block accepts from the bar —");
await dragColumn();
await page.locator('[data-range-lock="off"]').click();
await page.locator('[data-range-editor] input[placeholder^="Name"]').fill("Stations");
await page.locator('[data-range-editor] button:has-text("Apply to")').click();
await page.waitForTimeout(800);
ok((await at("mon", "ana", 0))?.locked !== true, "the selection is unlocked");
ok((await at("mon", "ana", 0))?.activity === "Stations", "and takes the change in the same press");
ok(await note().count() === 0, "with nothing to report, because nothing was refused");

console.log("— Locking an empty slot leaves nothing behind when it is unlocked —");
await setLock("ana", 20, true);
ok((await at("mon", "ana", 20))?.locked === true,
   "an empty slot can be locked — a deliberate gap is settled too");
await setLock("ana", 20, false);
ok((await at("mon", "ana", 20)) === null,
   "unlocking it empties the slot again, rather than leaving a blank block behind");

console.log("— A lock belongs to the default week, and stops there —");
// Settle Ana's 8:40 on the default Monday, then go to a real Monday.
await setLock("ana", 0, true);
ok((await at("mon", "ana", 0))?.locked === true, "the default Monday is settled");
// The next Monday, so the date is in the future and has no override.
const monday = await page.evaluate(() => {
  const d = new Date();
  d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7));
  return d.toISOString().slice(0, 10);
});
await page.locator('button:text-is("Specific date")').click();
await page.waitForTimeout(300);
await page.locator('input[type="date"]').fill(monday);
await page.waitForTimeout(600);
ok(await page.locator('[data-grid-date]').count() === 1, "the grid is on that date");
ok(await page.locator('[data-locked="1"]').count() === 0,
   "no 🔒 anywhere — the lock did not follow the schedule onto the date");

await cellOf("ana", 0).click();
await page.waitForTimeout(400);
ok(await editor().count() === 1, "the cell opens");
ok(await editLock().count() === 0,
   "and offers no 🔒 tick, like the day chips it sits beside");
await editor().locator('input[placeholder^="Activity"]').fill("Assembly");
await editor().locator('button:text-is("Apply")').click();
await page.waitForTimeout(700);
const override = await page.evaluate(
  (d) => JSON.parse(localStorage.getItem("lesson-plan-app")).state.scheduleOverrides[d],
  monday,
);
ok(override?.ana?.[0]?.activity === "Assembly",
   "the date takes the change the default week would have refused");
ok(override?.ana?.[0]?.locked === undefined, "and the cell it wrote carries no lock");
ok(!Object.values(override ?? {}).some((slots) => slots.some((c) => c?.locked)),
   "nor does anything else the override was seeded with");
ok((await at("mon", "ana", 0))?.locked === true,
   "while the default week is untouched and still settled");

console.log("— And the bulk bar drops the chip there too —");
const d0 = await cellOf("ana", 0).boundingBox();
const d3 = await cellOf("ana", 3).boundingBox();
await page.mouse.move(d0.x + d0.width / 2, d0.y + d0.height / 2);
await page.mouse.down();
for (let y = d0.y; y <= d3.y + d3.height; y += 8)
  await page.mouse.move(d0.x + d0.width / 2, y);
await page.mouse.up();
await page.waitForTimeout(500);
ok(await page.locator("[data-range-editor]").count() === 1, "the bulk bar opens on a date");
ok(await page.locator("[data-range-lock]").count() === 0, "with no Lock chips on it");
await page.locator('[data-range-editor] button:text-is("Done")').click();
await page.waitForTimeout(300);
await page.locator('button:text-is("Default week")').click();
await page.waitForTimeout(500);
ok(await page.locator('[data-locked="1"]').count() >= 1,
   "and the 🔒 is back on the default week, where it lives");

console.log("— A right-click is no longer a mechanism —");
await cellOf("ana", 2).click({ button: "right" });
await page.waitForTimeout(400);
ok(await page.locator("[data-lock-menu]").count() === 0, "there is no context menu to find");

console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
