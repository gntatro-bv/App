import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
import { fakeSupabase } from "./fakesupa.mjs";
const BASE = "http://localhost:4403/App/";
const HOST = "https://fake.supabase.co";
const ROOM = "dddddddd-eeee-4fff-8aaa-bbbbbbbbbbbb";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ FAIL: " + m); } };

/**
 * Putting a day's scores back.
 *
 * The entries table is append-only and insert-only, so every score
 * anyone logged is still there even when this device's copy is not.
 * The ordinary pull cannot bring them back — it asks only for rows
 * newer than the last one merged, and it skips the teacher's own
 * mirrored scores so they do not double up. This recovers one whole
 * date, the teacher's own included.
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
    // Yesterday survived; today is the day that vanished.
    data: { g1: { "2026-09-28": 55 } },
    dataBy: {}, dataTrials: {}, dataNotes: {},
  }],
  syncConfig: { url: HOST, anonKey: "anon", roomId: ROOM, pin: "1234" },
  masterSchedule: { mon: {}, tue: {}, wed: {}, thu: {}, fri: {} },
  scheduleOverrides: {},
  staff: [{ id: "tatro", name: "Mr. Tatro", color: "#faca9c", isTeacher: true, active: true }],
  staffTime: { mon: {}, tue: {}, wed: {}, thu: {}, fri: {} },
  plans: [], buses: [],
  // Pretend everything up to now was already merged, which is why a
  // plain Pull finds nothing to do.
  lastPulledAt: new Date(Date.now() + 60_000).toISOString(),
};

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" });
const ctx = await browser.newContext({ viewport: { width: 1400, height: 1100 } });
const db = fakeSupabase(ctx, { host: HOST });

// What the cloud still holds for today: two from a para, one the
// teacher entered on their own Data Tracker (mirrored).
for (const e of [
  { room_id: ROOM, student_id: "ana", goal_id: "g1", date: today, value: 80, para_name: "Dana", note: "steady all morning" },
  { room_id: ROOM, student_id: "ana", goal_id: "g2", date: today, value: 12, para_name: "Dana" },
  { room_id: ROOM, student_id: "ana", goal_id: "g1", date: today, value: 90, para_name: "__teacher-mirror" },
]) db.entries.push({ ...e, id: db.entries.length + 1, created_at: new Date(Date.now() - 3600_000 + db.entries.length).toISOString() });

const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR:", e.message));
page.on("dialog", (d) => d.accept());
await page.addInitScript((s) => {
  sessionStorage.setItem("teacher-lock-skipped", "1");
  if (sessionStorage.getItem("seeded")) return;
  sessionStorage.setItem("seeded", "1");
  localStorage.setItem("lesson-plan-app", JSON.stringify({ version: 17, state: s }));
}, state);

const data = () =>
  page.evaluate(() =>
    JSON.parse(localStorage.getItem("lesson-plan-app")).state.students[0],
  );

await page.goto(`${BASE}#/data`);
await page.waitForTimeout(1600);

console.log("— The day really is missing to start with —");
let st = await data();
ok(st.data.g1?.[today] === undefined, "today has no score on this device");
ok(st.data.g1?.["2026-09-28"] === 55, "while the day before is untouched");

console.log("— A plain Pull cannot get it back —");
if ((await page.locator("button", { hasText: "⬇ Pull now" }).count()) === 0) {
  await page.locator("summary, button").filter({ hasText: /Para sync/ }).first().click();
  await page.waitForTimeout(500);
}
await page.locator("button", { hasText: "⬇ Pull now" }).click();
await page.waitForTimeout(1200);
st = await data();
ok(st.data.g1?.[today] === undefined,
   "it asks only for rows newer than the last merge, so the day stays missing");

console.log("— It shows what is up there before it changes anything —");
ok(await page.locator("[data-recover-date]").count() === 1, "there is a date to look at");
ok(await page.locator("[data-recover-date]").inputValue() === today, "defaulting to today");
await page.locator("[data-recover-look]").click();
await page.waitForTimeout(1500);
const rowsShown = await page.locator("[data-preview-row]").count();
ok(rowsShown === 3, `every logged score is listed (${rowsShown})`);
const previewText = await page.locator("[data-preview-row]").first().innerText();
ok(/Ana/.test(previewText), `naming the child, not an id (${previewText.replace(/\n|\t/g, " ")})`);
ok(/steady all morning/.test((await page.locator("[data-preview-row]").allInnerTexts()).join(" ")),
   "and the note that came with it");
st = await data();
ok(st.data.g1?.[today] === undefined, "looking changes nothing on its own");

console.log("— Then putting them back is a second, deliberate press —");
await page.locator("[data-recover-merge]").click();
await page.waitForTimeout(1500);
st = await data();
ok(st.data.g1?.[today] === 90, `the teacher's own score is back (${st.data.g1?.[today]})`);
ok(st.data.g2?.[today] === 12, `and the para's (${st.data.g2?.[today]})`);
ok(st.dataNotes.g1?.[today] === "steady all morning", "with the note that came with it");
ok(st.dataBy.g1?.[today] === "", "the teacher's own is attributed to nobody, not to the mirror");
ok(st.dataBy.g2?.[today] === "Dana", "the para's keeps their name");
ok(st.data.g1?.["2026-09-28"] === 55, "and the day before is still untouched");

console.log("— It adds; it does not clear —");
await page.locator("[data-recover-look]").click();
await page.waitForTimeout(1200);
await page.locator("[data-recover-merge]").click();
await page.waitForTimeout(1200);
st = await data();
ok(st.data.g1?.[today] === 90, "running it twice changes nothing");
ok(Object.keys(st.data.g1).length === 2, "and invents no extra days");

console.log("— A date with nothing in the cloud says so —");
await page.locator("[data-recover-date]").fill("2026-09-21");
await page.locator("[data-recover-look]").click();
await page.waitForTimeout(1200);
ok(/Nothing in the cloud/.test(await page.locator("body").innerText()),
   "rather than reporting a silent success");
st = await data();
ok(st.data.g1?.[today] === 90, "and nothing already recovered is disturbed");

console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
