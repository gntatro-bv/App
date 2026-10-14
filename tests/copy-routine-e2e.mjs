import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";

/**
 * A PT / OT / SLP task copies from one child to another the way a goal
 * does: its directions, video and photos come with it, its check-offs do
 * not, and it lands in the same kind of list (a PT task in PT).
 */
const BASE = "http://localhost:4403/App/";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ FAIL: " + m); } };

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" });
const page = await browser.newPage({ viewport: { width: 1300, height: 1000 } });
page.on("pageerror", (e) => console.log("PAGEERROR:", e.message));
await page.addInitScript(() => {
  sessionStorage.setItem("teacher-lock-skipped", "1");
  if (sessionStorage.getItem("seeded")) return;
  sessionStorage.setItem("seeded", "1");
  const kid = (id, name, extra) => ({ id, name, fullName: name, goals: [], data: {}, targets: {}, ...extra });
  localStorage.setItem("lesson-plan-app", JSON.stringify({ version: 25, state: {
    students: [
      kid("ana", "Ana", {
        ptEnabled: true,
        ptItems: [{ id: "pt1", label: "Wall push-ups", weeklyTarget: 3, directions: "10 slow reps", videoUrl: "https://example.com/v" }],
        ptLog: { pt1: { "2026-10-13": { by: "Dee" } } },
      }),
      kid("ben", "Ben", {}),
    ],
    staff: [{ id: "t", name: "Teacher", color: "#faca9c", isTeacher: true, active: true }],
    masterSchedule: { mon: {}, tue: {}, wed: {}, thu: {}, fri: {} },
    scheduleOverrides: {}, plans: [],
  }}));
});
const kids = () => page.evaluate(() => JSON.parse(localStorage.getItem("lesson-plan-app")).state.students);

await page.goto(`${BASE}#/students`);
await page.waitForTimeout(1200);

console.log("— Copying a PT task —");
ok(await page.locator('[data-paste-routine]').count() === 0, "nothing to paste before a copy");
await page.locator('[data-copy-routine="Wall push-ups"]').click();
await page.waitForTimeout(200);
ok((await page.locator('[data-copy-routine="Wall push-ups"]').innerText()).includes("✓"), "the copied task shows a tick");
ok(await page.locator('[data-paste-routine="pt"]').count() === 2, "a paste button appears in each child's PT section");
ok(await page.locator('[data-paste-routine="ot"], [data-paste-routine="slp"]').count() === 0,
   "but not in OT or SLP — a PT task goes into PT");

console.log("— Pasting it onto another child —");
await page.locator('[data-paste-routine="pt"]').nth(1).click();
await page.waitForTimeout(300);
const ben = (await kids()).find((k) => k.id === "ben");
const pasted = ben.ptItems?.[0];
ok(ben.ptEnabled === true, "Ben's PT routine was switched on");
ok(pasted?.label === "Wall push-ups" && pasted.weeklyTarget === 3, "the task arrived with its name and target");
ok(pasted?.directions === "10 slow reps" && pasted.videoUrl === "https://example.com/v", "and its directions and video");
ok(pasted?.id && pasted.id !== "pt1", "under a new id");
ok(!ben.ptLog, "with none of Ana's check-offs");

console.log("— Pasting twice onto the same child —");
await page.locator('[data-paste-routine="pt"]').nth(1).click();
await page.waitForTimeout(300);
const twice = (await kids()).find((k) => k.id === "ben").ptItems.map((i) => i.label);
ok(twice.join("|") === "Wall push-ups|Wall push-ups (copy)", `the second copy is told apart (${twice.join(", ")})`);

console.log("— The original is untouched —");
const ana = (await kids()).find((k) => k.id === "ana");
ok(ana.ptItems.length === 1 && ana.ptLog?.pt1, "Ana keeps her task and its check-offs");

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
