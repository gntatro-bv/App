import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
const BASE = "http://localhost:4403/App/";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ FAIL: " + m); } };

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await ctx.clock.install({ time: new Date("2026-09-14T09:30:00") });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR:", e.message));

// One adult on two tasks that end at different times, a second adult on
// one, and a speech pull-out — every case the card has to handle.
await page.addInitScript(() => {
  sessionStorage.setItem("teacher-lock-skipped", "1");
  if (sessionStorage.getItem("seeded")) return;
  sessionStorage.setItem("seeded", "1");
  const blank = () => Array(28).fill(null);
  const kid = (id, name) => ({ id, name, fullName: name, goals: [], data: {},
    targets: { sped:0, genEd:0, genEdNS:0, speech:0, ot:0, pt:0, extra:0 } });
  const cell = (activity, service, staffId) => ({ activity, service, staffId });
  const rows = { a: blank(), b: blank(), c: blank(), d: blank(), e: blank() };
  for (let i = 2; i <= 7; i++) {
    rows.a[i] = cell("Gait Trainer", "sped", "p1");
    if (i <= 5) rows.b[i] = cell("iReady", "sped", "p1");
    rows.c[i] = cell("Math Group", "sped", "p2");
    rows.d[i] = cell("Math Group", "sped", "p2");
  }
  rows.e[2] = cell("Speech pull-out", "speech", "p2");
  rows.e[3] = cell("Speech pull-out", "speech", "p2");
  const days = ["mon","tue","wed","thu","fri"];
  localStorage.setItem("lesson-plan-app", JSON.stringify({ version: 20, state: {
    students: [kid("a","Avery"), kid("b","Bartholomew"), kid("c","Casey"),
               kid("d","Devon"), kid("e","Emery")],
    staff: [
      { id: "t", name: "Teacher", color: "#faca9c", isTeacher: true, active: true },
      { id: "p1", name: "Dee", color: "#86efac", active: true },
      { id: "p2", name: "Robin", color: "#bfdbfe", active: true },
    ],
    masterSchedule: Object.fromEntries(days.map((d) => [d, JSON.parse(JSON.stringify(rows))])),
    scheduleOverrides: {}, plans: [],
  }}));
});
await page.goto(`${BASE}#/rotations`);
await page.waitForTimeout(1500);

console.log("— One adult is one box —");
const cards = await page.locator("[data-group]").evaluateAll(
  (e) => e.map((x) => ({ name: x.dataset.group, parts: Number(x.dataset.parts) })));
ok(cards.length === 2, `two adults in the room, two boxes (${cards.length})`);
const dee = page.locator('[data-group="Gait Trainer + iReady"]');
ok(await dee.count() === 1, "Dee's two jobs are in one box");
ok(cards.find((c) => c.name === "Gait Trainer + iReady").parts === 2,
   "split into two parts");
const deeText = await dee.innerText();
ok(/Dee/.test(deeText), "headed by the adult, not by an activity");
ok(/2 groups/.test(deeText), "and it says there are two groups on it");
ok(/Gait Trainer/.test(deeText) && /iReady/.test(deeText), "both jobs are named inside");
ok(/Avery/.test(deeText) && /Bartholomew/.test(deeText),
   "with each child beside the work they are doing");
ok(!/Barthol…|Barthol\.\.\./.test(deeText), "and a long name is not cut off");

console.log("— Each part keeps its own clock —");
ok(/to 10:45/.test(deeText) && /to 10:15/.test(deeText),
   "the two parts end at different times, and both are shown");
ok(/44 min/.test(deeText),
   "the box counts down to the FIRST change, not the last");
const robin = page.locator('[data-group="Math Group"]');
ok(!/to 10:/.test(await robin.innerText()),
   "a box with one job does not repeat its end time");
ok(!/groups/.test(await robin.innerText()), "nor claim to have several");

console.log("— Speech, OT and PT are the schedule's orange —");
const speech = page.locator('[data-away="Speech pull-out"]');
ok(await speech.count() === 1, "the pull-out is out of the room");
const bar = await speech.locator("div").first().evaluate(
  (e) => getComputedStyle(e).backgroundColor);
ok(bar === "rgb(255, 153, 0)", `and painted #ff9900 (${bar})`);
const deeBar = await dee.locator("header").evaluate(
  (e) => getComputedStyle(e).backgroundColor);
ok(deeBar === "rgb(134, 239, 172)", `while an INT-R box keeps the adult's colour (${deeBar})`);

console.log("— Previewing another block does not fake a countdown —");
await page.locator("[data-preview-fwd]").click();
await page.locator("[data-preview-fwd]").click();
await page.waitForTimeout(500);
const previewed = await page.locator("[data-rotation-cards]").innerText();
ok(/PREVIEW/.test(await page.locator("body").innerText()), "it says it is a preview");
ok(!/1[0-9][0-9] min/.test(previewed),
   "no three-figure countdown from a clock that is not in the block");
ok(/–/.test(previewed), "the block's own start and end are shown instead");

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
