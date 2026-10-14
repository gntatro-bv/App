import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
import { TEST_KEYS, fakeSupabase } from "./fakesupa.mjs";

/**
 * Intervention lines: a dated note of what changed for a child, drawn as a
 * dashed line on every one of their goal graphs on the Data Tracker. One
 * entry covers all of the child's goals, and the note never leaves the
 * laptop — not to a para phone, not to the board.
 */
const BASE = "http://localhost:4403/App/";
const HOST = "https://fake.supabase.co";
const ROOM = "11111111-2222-4333-8444-555555555555";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ FAIL: " + m); } };

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" });
const ctx = await browser.newContext({ viewport: { width: 1300, height: 1000 } });
const db = fakeSupabase(ctx, { host: HOST });
await ctx.clock.install({ time: new Date("2026-10-14T10:00:00") });

const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR:", e.message));
page.on("dialog", (d) => d.accept());
await page.addInitScript(([host, room, keys]) => {
  sessionStorage.setItem("teacher-lock-skipped", "1");
  if (sessionStorage.getItem("seeded")) return;
  sessionStorage.setItem("seeded", "1");
  const scores = (start) => Object.fromEntries(
    ["2026-09-21", "2026-09-28", "2026-10-05", "2026-10-12"].map((d, i) => [d, start + i * 10]),
  );
  localStorage.setItem("lesson-plan-app", JSON.stringify({ version: 25, state: {
    syncConfig: { url: host, anonKey: "anon", roomId: room, pin: "1234", ...keys },
    students: [{
      id: "ana", name: "Ana", fullName: "Ana Example", targets: {},
      goals: [
        { id: "g1", label: "Reads CVC words", type: "percent", max: 100 },
        { id: "g2", label: "Follows directions", type: "percent", max: 100 },
      ],
      data: { g1: scores(40), g2: scores(20) },
    }],
    staff: [{ id: "t", name: "Teacher", color: "#faca9c", isTeacher: true, active: true }],
    masterSchedule: { mon: {}, tue: {}, wed: {}, thu: {}, fri: {} },
    scheduleOverrides: {}, plans: [],
  }}));
}, [HOST, ROOM, TEST_KEYS]);

const stored = () =>
  page.evaluate(() => JSON.parse(localStorage.getItem("lesson-plan-app")).state.students[0].interventions ?? []);

await page.goto(`${BASE}#/data`);
await page.waitForTimeout(1500);

console.log("— Adding a line —");
ok(await page.locator("[data-interventions]").count() === 1, "the Data Tracker has an intervention section");
ok(await page.locator("[data-intervention-line]").count() === 0, "no lines yet");
await page.locator("[data-intervention-add]").click();
ok(await page.locator("[data-intervention-date]").inputValue() === "2026-10-14", "the date starts on today");
ok(await page.locator("[data-intervention-save]").isDisabled(), "it cannot be saved without saying what changed");
await page.locator("[data-intervention-date]").fill("2026-10-01");
await page.locator("[data-intervention-note]").fill("Started new meds");
await page.locator("[data-intervention-save]").click();
await page.waitForTimeout(300);
let ivs = await stored();
ok(ivs.length === 1 && ivs[0].date === "2026-10-01" && ivs[0].note === "Started new meds", "it is saved on the child");

console.log("— It is drawn on every goal graph —");
ok(await page.locator("[data-intervention-line]").count() === 2, "one dashed line on each of the two graphs");
ok((await page.locator("[data-intervention-line] text").first().textContent())?.startsWith("Started"),
   "with a short label beside it");
await page.locator("[data-intervention-line] rect").first().click();
await page.waitForTimeout(200);
ok(/Started new meds/.test(await page.locator("[data-intervention-picked]").first().innerText()),
   "a tap shows the whole note under the graph");

console.log("— A change before the first score is left off the graphs —");
await page.locator("[data-intervention-add]").click();
await page.locator("[data-intervention-date]").fill("2026-09-01");
await page.locator("[data-intervention-note]").fill("Summer program ended");
await page.locator("[data-intervention-save]").click();
await page.waitForTimeout(300);
ivs = await stored();
ok(ivs.length === 2 && ivs[0].date === "2026-09-01", "it is kept, oldest first");
ok(await page.locator("[data-intervention-line]").count() === 2, "but drawn nowhere, as there is no data before it");

console.log("— Editing and removing —");
await page.locator(`[data-intervention="${ivs[1].id}"] button`).first().click();
await page.locator("[data-intervention-note]").fill("Moved to smaller group");
await page.locator("[data-intervention-save]").click();
await page.waitForTimeout(300);
ok((await stored()).find((i) => i.id === ivs[1].id)?.note === "Moved to smaller group", "a note can be changed");
await page.locator(`[data-intervention-remove="${ivs[0].id}"]`).click();
await page.waitForTimeout(300);
ok((await stored()).length === 1, "and a line removed");

console.log("— It never leaves the laptop —");
await page.goto(`${BASE}#/schedule`);
await page.waitForTimeout(1000);
await page.getByRole("button", { name: /Push schedule/ }).click();
await page.waitForTimeout(1500);
const sent = JSON.stringify(db.all());
ok(db.all().length > 0, "the room was pushed");
ok(!sent.includes("Moved to smaller group") && !sent.includes("interventions"),
   "with no intervention in it, for paras or the board");

console.log("— It survives a reload —");
await page.goto(`${BASE}#/data`);
await page.reload();
await page.waitForTimeout(1500);
ok(await page.locator("[data-intervention-line]").count() === 2, "the line is still on both graphs");

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
