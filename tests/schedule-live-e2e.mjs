import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
import { TEST_KEYS, fakeSupabase, linkParam } from "./fakesupa.mjs";
const BASE = "http://localhost:4403/App/";
const HOST = "https://fake.supabase.co";
const ROOM = "55555555-6666-4777-8888-999999999999";
const CFG = linkParam({ url: HOST, anonKey: "anon", roomId: ROOM }, "view");
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ FAIL: " + m); } };

/**
 * A block retagged on the Program Schedule has to reach the board.
 *
 * It used to show on the teacher's own screen at once and never on the
 * wall, because the room row is only written by the Push button — so a
 * child moved from INT-R to Gen Ed went on being drawn the old way.
 */
const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" });
const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
const db = fakeSupabase(ctx, { host: HOST });
await ctx.clock.install({ time: new Date("2026-09-14T09:30:00") });

const teacher = await ctx.newPage();
teacher.on("pageerror", (e) => console.log("PAGEERROR(teacher):", e.message));
await teacher.addInitScript(([host, room, keys]) => {
  sessionStorage.setItem("teacher-lock-skipped", "1");
  if (sessionStorage.getItem("seeded")) return;
  sessionStorage.setItem("seeded", "1");
  const blank = () => Array(28).fill(null);
  const kid = (id, name) => ({ id, name, fullName: name, goals: [], data: {},
    targets: { sped:0, genEd:0, genEdNS:0, speech:0, ot:0, pt:0, extra:0 } });
  const rows = { a: blank(), b: blank() };
  for (let i = 2; i <= 6; i++) {
    rows.a[i] = { activity: "Math", service: "sped", staffId: "p1" };
    rows.b[i] = { activity: "Math", service: "sped", staffId: "p1" };
  }
  const days = ["mon","tue","wed","thu","fri"];
  localStorage.setItem("lesson-plan-app", JSON.stringify({ version: 20, state: {
    syncConfig: { url: host, anonKey: "anon", roomId: room, pin: "1234", ...keys },
    students: [kid("a","Avery"), kid("b","Bartholomew")],
    staff: [
      { id: "t", name: "Teacher", color: "#d9c9a8", isTeacher: true, active: true },
      { id: "p1", name: "Dee", color: "#c7b8f0", active: true },
    ],
    masterSchedule: Object.fromEntries(days.map((d) => [d, JSON.parse(JSON.stringify(rows))])),
    scheduleOverrides: {}, plans: [],
  }}));
}, [HOST, ROOM, TEST_KEYS]);

await teacher.goto(`${BASE}#/schedule`);
await teacher.waitForTimeout(1200);
await teacher.getByRole("button", { name: /Push schedule/ }).click();
await teacher.waitForTimeout(1200);

const screen = await ctx.newPage();
screen.on("pageerror", (e) => console.log("PAGEERROR(screen):", e.message));
await screen.goto(`${BASE}#/room-view?c=${CFG}`);
await screen.waitForTimeout(2200);
await screen.locator("[data-tab=rotations]").click();
await screen.waitForTimeout(800);

console.log("— Both children start on the same tag —");
const before = await screen.locator("[data-part]").allInnerTexts();
ok(before.length === 1, `one group on the board (${before.length})`);
ok(/INT-R/.test(before[0]) && /Avery/.test(before[0]) && /Bartholomew/.test(before[0]),
   "both in it, tagged INT-R");

console.log("— One is retagged to Gen Ed —");
await teacher.evaluate(() => {
  const p = JSON.parse(localStorage.getItem("lesson-plan-app"));
  for (const d of ["mon","tue","wed","thu","fri"])
    for (let i = 2; i <= 6; i++) p.state.masterSchedule[d].a[i].service = "genEd";
  localStorage.setItem("lesson-plan-app", JSON.stringify(p));
});
await teacher.reload();
await teacher.waitForTimeout(1500);
await teacher.goto(`${BASE}#/rotations`);
await teacher.waitForTimeout(1200);
const own = await teacher.locator("[data-part]").allInnerTexts();
ok(own.length === 2, "the teacher's own screen splits them at once");
ok(own.some((t) => /Gen Ed/.test(t) && /Avery/.test(t)), "Avery is Gen Ed there");

console.log("— And the board follows, with nobody pressing Push —");
// The upload is held back a few seconds so a drag is one push, then the
// screen is told to come back for it on its next minute.
await ctx.clock.runFor(70_000);
await screen.waitForTimeout(2000);
const after = await screen.locator("[data-part]").allInnerTexts();
ok(after.length === 2, `the board split them too (${after.length})`);
ok(after.some((t) => /Gen Ed/.test(t) && /Avery/.test(t)),
   "Avery is Gen Ed on the wall");
ok(after.some((t) => /INT-R/.test(t) && /Bartholomew/.test(t)),
   "and Bartholomew is untouched");
const blocks = db.rows.get(ROOM)?.state?.schedule?.blocks ?? [];
ok(blocks.find((b) => b.student === "Avery")?.service === "Gen Ed",
   "the room row itself was rewritten");

console.log("— A test schedule is still never sent —");
await teacher.evaluate(() => {
  const p = JSON.parse(localStorage.getItem("lesson-plan-app"));
  p.state.activeScenarioId = "test-1";
  p.state.scenarios = [{ id: "test-1", name: "What if", schedule: p.state.masterSchedule, staffTime: {} }];
  p.state.parkedSchedule = p.state.masterSchedule;
  for (const d of ["mon","tue","wed","thu","fri"])
    for (let i = 2; i <= 6; i++) p.state.masterSchedule[d].a[i].activity = "SECRET TEST BLOCK";
  localStorage.setItem("lesson-plan-app", JSON.stringify(p));
});
await teacher.reload();
await teacher.waitForTimeout(1500);
await ctx.clock.runFor(70_000);
await teacher.waitForTimeout(1500);
ok(!JSON.stringify(db.rows.get(ROOM)?.state ?? {}).includes("SECRET TEST BLOCK"),
   "a test schedule never reaches the room, automatically or otherwise");

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
