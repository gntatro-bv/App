import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
import { TEST_KEYS, fakeSupabase, linkParam } from "./fakesupa.mjs";
const BASE = "http://localhost:4403/App/";
const HOST = "https://fake.supabase.co";
const ROOM = "11111111-2222-4333-8444-666666666666";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ FAIL: " + m); } };

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
const db = fakeSupabase(ctx, { host: HOST });

const teacher = await ctx.newPage();
teacher.on("pageerror", (e) => console.log("PAGEERROR(teacher):", e.message));
await teacher.addInitScript(([host, room, keys]) => {
  sessionStorage.setItem("teacher-lock-skipped", "1");
  if (sessionStorage.getItem("seeded")) return;
  sessionStorage.setItem("seeded", "1");
  localStorage.setItem("lesson-plan-app", JSON.stringify({
    version: 18,
    state: { syncConfig: { url: host, anonKey: "anon", roomId: room, pin: "1234", ...keys } },
  }));
}, [HOST, ROOM, TEST_KEYS]);

console.log("— A goal is given a rubric where the goal is set up —");
await teacher.goto(`${BASE}#/students`);
await teacher.waitForTimeout(1200);
// Open the first child's card, if the list opens collapsed.
// The first card in the seeded roster has no goals at all, so open one
// that has some.
await teacher.locator("button", { hasText: /Show IEP goals \([1-9]\d*\)/ }).first().click();
await teacher.waitForTimeout(700);
ok(await teacher.locator("[data-rubric-toggle]").count() > 0,
   "every goal offers the ▦ button — a rubric is a choice when setting one up");
await teacher.locator("[data-rubric-toggle]").first().click();
await teacher.waitForTimeout(400);
const ed = teacher.locator("[data-rubric-editor]");
ok(await ed.count() === 1, "tapping it turns the rubric on and opens the editor");
ok(await teacher.locator("[data-rubric-level='4']").count() === 1,
   "it opens on four levels");

console.log("— The scale is the teacher's choice, 3 to 6 —");
await teacher.locator("[data-rubric-levels]").selectOption("6");
await teacher.waitForTimeout(300);
ok(await teacher.locator("[data-rubric-level='6']").count() === 1, "six columns");
ok(/Level 6/.test(await ed.inputValue ? await teacher.locator("[data-rubric-level='6']").inputValue() : ""),
   "and the new one is named rather than left blank");
await teacher.locator("[data-rubric-levels]").selectOption("3");
await teacher.waitForTimeout(300);
ok(await teacher.locator("[data-rubric-level='4']").count() === 0, "back to three");
ok(await teacher.locator("[data-rubric-level='1']").inputValue() === "Not yet",
   "and the words that survived are still there");
await teacher.locator("[data-rubric-levels]").selectOption("4");
await teacher.waitForTimeout(300);

console.log("— Categories are what they tap —");
for (const label of ["Follows directions", "Starts work alone"]) {
  await teacher.locator("[data-add-rubric-cat]").click();
  await teacher.waitForTimeout(200);
  await teacher.locator("[data-rubric-cat]").last().fill(label);
  await teacher.waitForTimeout(200);
}
ok(await teacher.locator("[data-rubric-cat]").count() === 2, "two categories");

console.log("— Or every box is written out —");
await teacher.locator('[data-rubric-style="cells"]').click();
await teacher.waitForTimeout(400);
const catId = await teacher.locator("[data-rubric-cat]").first().getAttribute("data-rubric-cat");
ok(await teacher.locator("[data-rubric-cell]").count() === 8,
   "two categories × four levels of boxes to type in");
for (let i = 1; i <= 4; i++)
  await teacher.locator(`[data-rubric-cell="${catId}|${i}"]`).fill(`Level ${i} here: own words`);
await teacher.waitForTimeout(300);
ok(await teacher.locator(`[data-rubric-cell="${catId}|1"]`).inputValue() === "Level 1 here: own words",
   "and they hold what is typed");
await teacher.locator("[data-rubric-levels]").selectOption("5");
await teacher.waitForTimeout(400);
ok(await teacher.locator(`[data-rubric-cell="${catId}|4"]`).inputValue() === "Level 4 here: own words",
   "growing the scale leaves the written words under the columns they were written for");
ok(await teacher.locator(`[data-rubric-cell="${catId}|5"]`).inputValue() === "",
   "and the new column is empty rather than borrowed from the one beside it");
await teacher.locator("[data-rubric-levels]").selectOption("4");
await teacher.waitForTimeout(400);
await teacher.locator('[data-rubric-style="shared"]').click();
await teacher.waitForTimeout(300);
ok(await teacher.locator("[data-rubric-cell]").count() === 0, "switching back hides the boxes");
await teacher.locator('[data-rubric-style="cells"]').click();
await teacher.waitForTimeout(300);
ok(await teacher.locator(`[data-rubric-cell="${catId}|1"]`).inputValue() === "Level 1 here: own words",
   "and switching does not throw the words away");
// Leave this goal on the written-out shape: the rest of the run checks
// that it reaches the rater that way.
await teacher.waitForTimeout(200);

console.log("— A round is one send —");
await teacher.goto(`${BASE}#/rubrics`);
await teacher.waitForTimeout(900);
ok(/Rubrics/.test(await teacher.locator("h1").innerText()), "the rubrics page opens");
await teacher.locator("[data-new-round]").click();
await teacher.waitForTimeout(400);
const builder = teacher.locator("[data-round-builder]");
ok(await builder.count() === 1, "the builder opens");
ok(await teacher.locator("[data-round-create]").isDisabled(),
   "with nothing to send until there is a name and a child");

for (const name of ["Ms. Kowalski", "Mr. Idris"]) {
  await teacher.locator("[data-rater-input]").fill(name);
  await teacher.locator("[data-rater-input]").press("Enter");
  await teacher.waitForTimeout(200);
}
ok(await teacher.locator("[data-rater-chip]").count() === 2,
   "staff are added by typing a name — no account, no invitation");

const itemKey = await teacher.locator("[data-pick-item]").first().getAttribute("data-pick-item");
await teacher.locator(`[data-pick-item="${itemKey}"]`).check();
await teacher.waitForTimeout(300);
ok(await teacher.locator("[data-item-rater]").count() === 2,
   "and each child shows who is being asked about them");
// Narrow one: Mr. Idris is not asked about this child.
await teacher.locator(`[data-item-rater="${itemKey}|Mr. Idris"]`).click();
await teacher.waitForTimeout(200);

const due = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10);
await teacher.locator("[data-round-due]").fill(due);
await teacher.locator("[data-round-name]").fill("Fall check-in");
const code = await teacher.locator("[data-round-code]").inputValue();
ok(/^\d{4}$/.test(code), `a four-digit code is generated to send with it (${code})`);
await teacher.locator("[data-round-create]").click();
await teacher.waitForTimeout(600);
ok(await teacher.locator("[data-round]").count() === 1, "the round is listed");
ok(db.count("rubric") === 0, "and nothing has gone up until it is sent");
ok(await teacher.locator("[data-round-stale]").count() === 1, "which the card says");
ok(/Not sent yet/.test(await teacher.locator("[data-round-stale]").innerText()),
   "in those words");

await teacher.locator("[data-round-send]").click();
await teacher.waitForTimeout(1200);
// The round is sealed with a key of its own, made on this send. The fake
// server is handed it so the checks below can read what went up.
const roundKey = await teacher.evaluate(
  () => JSON.parse(localStorage.getItem("lesson-plan-app")).state.rubricRounds[0].key ?? "",
);
ok(roundKey.length > 20 && roundKey !== TEST_KEYS.roomKey && roundKey !== TEST_KEYS.viewKey,
   "the round gets its own key, not the room's");
ok(db.count("rubric") === 0, "and nothing on the server opens with the room's keys");
db.addKey(roundKey);
ok(db.count("rubric") === 1, "sending puts it where the staff can reach it");
ok(await teacher.locator("[data-round-stale]").count() === 0, "and the warning goes");
const row = db.all().find((r) => r.state.kind === "rubric").state;
ok(row.items.length === 1 && row.items[0].raters.join() === "Ms. Kowalski",
   "carrying only the rater who was actually asked about that child");
ok(row.items[0].categories.length === 2 && row.items[0].levels.length === 4,
   "and its own copy of the rubric, so a later rewrite can't change what was asked");
ok(row.items[0].style === "cells" && row.items[0].categories[0].cells.length === 4,
   "including which shape it is and every box that was written");
ok(!JSON.stringify(row).includes("fullName"), "no last names travel with it");

console.log("— The colleague opens the link —");
const link = await teacher.evaluate(() => {
  const s = JSON.parse(localStorage.getItem("lesson-plan-app")).state;
  const r = s.rubricRounds[0];
  const c = s.syncConfig;
  return btoa(JSON.stringify({ u: c.url, k: c.anonKey, r: c.roomId, d: r.id, q: r.key }));
});
const staff = await ctx.newPage();
staff.on("pageerror", (e) => console.log("PAGEERROR(staff):", e.message));
await staff.goto(`${BASE}#/rubric?c=${link}`);
await staff.waitForTimeout(1500);
ok(await staff.locator("[data-rubric-code]").count() === 1, "it asks for the code first");
await staff.locator("[data-rubric-code]").fill("0000");
await staff.locator("[data-rubric-unlock]").click();
await staff.waitForTimeout(400);
ok(await staff.locator("[data-rubric-code]").count() === 1, "a wrong code gets nowhere");
await staff.locator("[data-rubric-code]").fill(code);
await staff.locator("[data-rubric-unlock]").click();
await staff.waitForTimeout(500);
ok(await staff.locator("[data-rubric-me]").count() === 2, "then they pick their own name");
await staff.locator('[data-rubric-me="Mr. Idris"]').click();
await staff.waitForTimeout(400);
ok(/Nothing is being asked of you/.test(await staff.locator("body").innerText()),
   "someone not asked about this child is told so, not shown the child");
await staff.locator("[data-rubric-not-me]").click();
await staff.waitForTimeout(300);
await staff.locator('[data-rubric-me="Ms. Kowalski"]').click();
await staff.waitForTimeout(500);
ok(await staff.locator("[data-rubric-child]").count() === 1, "the right colleague sees the child");
ok(await staff.locator("[data-level]").count() === 8, "two categories × four levels of buttons");
ok(/Level 3 here: own words/.test(await staff.locator("[data-rubric-child]").innerText()),
   "and on a written-out rubric they read the words typed for that box, not the column heading");

console.log("— Tapping is the whole interaction —");
const studentId = await staff.locator("[data-rubric-child]").getAttribute("data-rubric-child");
const levels = await staff.locator("[data-level]").all();
const ids = await Promise.all(levels.map((l) => l.getAttribute("data-level")));
const cats = [...new Set(ids.map((i) => i.split("|")[1]))];
await staff.locator(`[data-level="${studentId}|${cats[0]}|3"]`).click();
await staff.waitForTimeout(200);
ok(/1 of 2 answered/.test(await staff.locator("[data-rubric-child]").innerText()),
   "it counts what is left rather than demanding all of it at once");
await staff.locator(`[data-level="${studentId}|${cats[1]}|1"]`).click();
await staff.waitForTimeout(200);
await staff.locator(`[data-rubric-comment="${studentId}"]`).fill("Much better since the seat change.");
await staff.waitForTimeout(200);

console.log("— A rewritten rubric is not silently the old one —");
await teacher.goto(`${BASE}#/rubrics`);
await teacher.waitForTimeout(900);
ok(await teacher.locator("[data-round-stale]").count() === 0, "nothing has changed yet");
await teacher.goto(`${BASE}#/students`);
await teacher.waitForTimeout(900);
await teacher.locator("button", { hasText: /Show IEP goals \([1-9]\d*\)/ }).first().click();
await teacher.waitForTimeout(600);
await teacher.locator("[data-rubric-toggle]").first().click();
await teacher.waitForTimeout(400);
await teacher.locator(`[data-rubric-cell="${catId}|1"]`).fill("Reworded after sending");
await teacher.waitForTimeout(400);
await teacher.goto(`${BASE}#/rubrics`);
await teacher.waitForTimeout(900);
ok(await teacher.locator("[data-round-stale]").count() === 1,
   "rewriting a box after sending says the link is asking the old question");
await teacher.locator("[data-round-send]").click();
await teacher.waitForTimeout(1200);
ok(await teacher.locator("[data-round-stale]").count() === 0, "and sending settles it");

console.log("— A half-finished answer survives the page closing —");
await staff.reload();
await staff.waitForTimeout(1500);
ok(await staff.locator("[data-rubric-me]").count() === 0, "their name is remembered");
const keptText = await staff.locator("[data-rubric-child]").innerText();
ok(/2 of 2 answered/.test(keptText), "and so are their taps");

await staff.locator(`[data-rubric-send="${studentId}"]`).click();
await staff.waitForTimeout(1200);
ok(await staff.locator("[data-rubric-sent]").count() === 1, "sending says thank you");
ok(db.entries.length === 2, `each category travels as its own row (${db.entries.length})`);
ok(db.entries.every((e) => /^rubric:/.test(e.goal_id)),
   "namespaced so no reader mistakes it for a score");
ok(db.entries.every((e) => e.para_name === "Ms. Kowalski"), "under their own name");
ok(db.entries.some((e) => /seat change/.test(e.note ?? "")), "the words come too");

console.log("— The teacher pulls it in —");
await teacher.goto(`${BASE}#/data`);
await teacher.waitForTimeout(1500);
if ((await teacher.locator("button", { hasText: "⬇ Pull now" }).count()) === 0) {
  await teacher.locator("summary, button").filter({ hasText: /Para sync/ }).first().click();
  await teacher.waitForTimeout(500);
}
await teacher.locator("button", { hasText: "⬇ Pull now" }).click();
await teacher.waitForTimeout(1500);
await teacher.goto(`${BASE}#/rubrics`);
await teacher.waitForTimeout(1200);
await teacher.locator("[data-round-toggle]").click();
await teacher.waitForTimeout(500);
const card = teacher.locator("[data-round]");
const avg = await teacher.locator("[data-result-avg]").innerText();
ok(avg === "2.0", `the answers are averaged (${avg} — a 3 and a 1)`);
ok(/33\.3% of the scale/.test(await card.innerText()),
   "and placed on this rubric's own scale");
ok(/seat change/.test(await card.innerText()), "their comment is shown");

console.log("— A rubric is never confused with a score —");
const stored = await teacher.evaluate(() => {
  const s = JSON.parse(localStorage.getItem("lesson-plan-app")).state;
  const st = s.students.find((x) => Object.keys(x.data ?? {}).some((k) => k.startsWith("rubric:")));
  return st ? "leaked" : "clean";
});
ok(stored === "clean", "no rubric answer reached student.data");
ok((await teacher.evaluate(() => JSON.parse(localStorage.getItem("lesson-plan-app")).state.rubricResponses.length)) === 2,
   "they are kept as rubric answers instead");

console.log("— The due date closes it, and only the teacher reopens it —");
await teacher.locator("[data-round-close]").click();
await teacher.waitForTimeout(600);
ok(/Closed/.test(await card.innerText()), "closing now shuts it");
await teacher.locator("[data-round-send]").click();
await teacher.waitForTimeout(1000);
await staff.reload();
await staff.waitForTimeout(1500);
ok(await staff.locator("[data-rubric-closed]").count() === 1,
   "the colleague's link says so rather than taking answers into a void");
ok(/ask .* to open it again/i.test(await staff.locator("[data-rubric-closed]").innerText()),
   "and tells them what to do about it");

teacher.once("dialog", (d) => d.accept(new Date(Date.now() + 9 * 864e5).toISOString().slice(0, 10)));
await teacher.locator("[data-round-reopen]").click();
await teacher.waitForTimeout(600);
ok(/Open/.test(await card.innerText()), "reopening asks for a new date and takes it");
ok(await teacher.locator("[data-round-stale]").count() === 1,
   "but the link still shows the old date until it is sent, and the card says so");
await teacher.locator("[data-round-send]").click();
await teacher.waitForTimeout(1000);
await staff.reload();
await staff.waitForTimeout(1500);
ok(await staff.locator("[data-rubric-closed]").count() === 0, "and the same link works again");
ok(await staff.locator("[data-rubric-child]").count() === 1, "for the same person, with their answers still on it");

console.log("— The demo shows it too —");
const demo = await ctx.newPage();
demo.on("pageerror", (e) => console.log("PAGEERROR(demo):", e.message));
await demo.goto(`${BASE}?demo=1#/rubrics`);
await demo.waitForTimeout(1600);
ok(await demo.locator("[data-round]").count() === 2,
   "the demo opens with a round already answered and one still running");
const open2 = demo.locator("[data-round]").first();
ok(/\d of \d answered/.test(await open2.innerText()), "each says how many have answered");
await demo.locator("[data-round-toggle]").last().click();
await demo.waitForTimeout(600);
const closedCard = demo.locator("[data-round]").last();
ok(await demo.locator("[data-result-avg]").count() > 0, "the closed one shows its results");
ok(/still to answer/.test(await closedCard.innerText()),
   "and names who never got round to it");
ok(/⚠/.test(await closedCard.innerText()),
   "a category the raters disagreed about is flagged rather than averaged away silently");

console.log("— It reaches the goal's graph as its own mark —");
await demo.goto(`${BASE}?demo=1#/data`);
await demo.waitForTimeout(1800);
const marks = await demo.locator("[data-rubric-mark]").count();
ok(marks > 0, `the closed round is drawn on the goal (${marks} diamonds)`);
ok(await demo.locator("[data-goal-rubric]").count() > 0, "with the numbers spelled out under the chart");
ok(/not counted as a score/.test(await demo.locator("[data-goal-rubric]").first().innerText()),
   "and said plainly to be a rubric, not a score");

console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
