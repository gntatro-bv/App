import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
const BASE = "http://localhost:4403/App/";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ FAIL: " + m); } };

const NAMES = ["Avery","Bartholomew","Casey","Devon","Emery","Finley","Harper",
               "Jordan","Quinn","Rowan","Sasha","Toby","Wren","Yusuf"];

/** Seed a day and open the rotation screen on it. */
async function board(browser, plan, { width = 1920, height = 1080 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  await ctx.clock.install({ time: new Date("2026-09-14T09:30:00") });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => console.log("PAGEERROR:", e.message));
  await p.addInitScript(([plan, names]) => {
    sessionStorage.setItem("teacher-lock-skipped", "1");
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    const blank = () => Array(28).fill(null);
    const kid = (id, name) => ({ id, name, fullName: name, goals: [], data: {},
      targets: { sped:0, genEd:0, genEdNS:0, speech:0, ot:0, pt:0, extra:0 } });
    const ids = plan.map((_, i) => `s${i}`);
    const rows = Object.fromEntries(ids.map((i) => [i, blank()]));
    plan.forEach(([act, svc, staff, len], n) => {
      for (let i = 3; i < 3 + len; i++) rows[`s${n}`][i] = { activity: act, service: svc, staffId: staff };
    });
    const days = ["mon","tue","wed","thu","fri"];
    localStorage.setItem("lesson-plan-app", JSON.stringify({ version: 20, state: {
      students: ids.map((id, n) => kid(id, names[n % names.length] + (n >= names.length ? ` ${n}` : ""))),
      staff: [
        { id: "t", name: "Teacher", color: "#d9c9a8", isTeacher: true, active: true },
        { id: "p1", name: "Dee", color: "#c7b8f0", active: true },
        { id: "p2", name: "Robin", color: "#bfdbfe", active: true },
        { id: "p3", name: "Sam", color: "#f4a6bb", active: true },
        { id: "p4", name: "Kit", color: "#a7d8f0", active: true },
        { id: "p5", name: "Noor", color: "#c4a3e8", active: true },
      ],
      masterSchedule: Object.fromEntries(days.map((d) => [d, JSON.parse(JSON.stringify(rows))])),
      scheduleOverrides: {}, plans: [],
    }}));
  }, [plan, NAMES]);
  await p.goto(`${BASE}#/rotations`);
  await p.waitForTimeout(1500);
  return { p, ctx };
}

/** Every back line present, and actually on the screen. */
async function checkBacks(p, label) {
  const cards = await p.locator("[data-away]").count();
  const backs = await p.locator("[data-away] [data-back]").count();
  ok(cards > 0, `${label}: there are ${cards} groups out of the room`);
  ok(backs === cards, `${label}: every one has a time back (${backs}/${cards})`);
  const texts = await p.locator("[data-away] [data-back]").allInnerTexts();
  ok(texts.every((t) => /back \d{1,2}:\d{2}/.test(t)),
     `${label}: each reads as a clock time`);
  const hidden = await p.locator("[data-away] [data-back]").evaluateAll((els) =>
    els.filter((e) => {
      const r = e.getBoundingClientRect();
      return r.height === 0 || r.bottom > window.innerHeight || r.top < 0;
    }).map((e) => e.textContent.trim()));
  ok(hidden.length === 0, `${label}: none of them is off the screen (${hidden.join("; ")})`);
  const scrolls = await p.locator("[data-away-list]").evaluate(
    (e) => e.scrollHeight > e.clientHeight + 1);
  ok(!scrolls, `${label}: the column does not scroll — a wall cannot be scrolled`);
  return cards;
}

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" });

console.log("— A couple of children out —");
{
  const { p, ctx } = await board(browser, [
    ["Speech pull-out", "speech", undefined, 2],
    ["Specials", "genEd", "p1", 4],
    ["Math Group", "sped", "p2", 6],
    ["Math Group", "sped", "p2", 6],
  ]);
  await checkBacks(p, "a couple");
  ok(await p.locator("[data-away-list]").evaluate(
    (e) => getComputedStyle(e).gridTemplateColumns.split(" ").length) === 1,
    "a: one column is enough");
  await ctx.close();
}

console.log("— Most of the class scattered —");
{
  const { p, ctx } = await board(browser, [
    ["Specials", "genEd", "p1", 4], ["Specials", "genEd", "p1", 4],
    ["Lunch", "genEd", "p2", 2], ["Lunch", "genEd", "p2", 2],
    ["Speech pull-out", "speech", undefined, 3],
    ["OT", "ot", undefined, 3],
    ["PT — stander", "pt", undefined, 2],
    ["Library", "genEd", "p3", 5],
    ["Gym", "genEd", "p4", 3],
    ["Music", "genEd", "p5", 4],
    ["Math Group", "sped", "p1", 6],
    ["Reading", "sped", "p2", 6],
  ]);
  const n = await checkBacks(p, "most of the class");
  ok(n >= 8, `eight separate groups are out at once (${n})`);
  const cols = await p.locator("[data-away-list]").evaluate(
    (e) => getComputedStyle(e).gridTemplateColumns.split(" ").length);
  ok(cols > 1, `the column flowed into ${cols} rather than running off the bottom`);
  ok(/out of the room\s*\(\d+\)/i.test(await p.locator("aside").innerText()),
     "and the heading counts how many children that is");
  await ctx.close();
}

console.log("— One group with a lot of children in it —");
{
  const { p, ctx } = await board(browser, [
    ...Array.from({ length: 10 }, () => ["Specials", "genEd", "p1", 4]),
    ["Math Group", "sped", "p2", 6],
  ]);
  await checkBacks(p, "one big group");
  // The back line comes before the faces, so a long list cannot push it off.
  const order = await p.locator('[data-away="Specials"]').evaluate((card) => {
    const back = card.querySelector("[data-back]");
    const face = card.querySelector("[data-face]");
    return back.compareDocumentPosition(face) & Node.DOCUMENT_POSITION_FOLLOWING ? "before" : "after";
  });
  ok(order === "before", "the time back is printed above the children, not below them");
  await ctx.close();
}

console.log("— On a laptop screen, not a wall —");
{
  const { p, ctx } = await board(browser, [
    ["Specials", "genEd", "p1", 4], ["Lunch", "genEd", "p2", 2],
    ["OT", "ot", undefined, 3], ["Gym", "genEd", "p4", 3],
    ["Music", "genEd", "p5", 4], ["Library", "genEd", "p3", 5],
    ["Math Group", "sped", "p1", 6],
  ], { width: 1280, height: 800 });
  await checkBacks(p, "1280x800");
  await ctx.close();
}

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
