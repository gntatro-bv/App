import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
import { TEST_KEYS, fakeSupabase, linkParam } from "./fakesupa.mjs";
const BASE = "http://localhost:4403/App/";
const HOST = "https://fake.supabase.co";
const ROOM = "44444444-5555-4666-8777-888888888888";
const CFG = linkParam({ url: HOST, anonKey: "anon", roomId: ROOM }, "view");
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ FAIL: " + m); } };

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" });
const ctx = await browser.newContext({ viewport: { width: 1400, height: 950 } });
const db = fakeSupabase(ctx, { host: HOST });
await ctx.clock.install({ time: new Date("2026-09-14T09:30:00") });

const teacher = await ctx.newPage();
teacher.on("pageerror", (e) => console.log("PAGEERROR(teacher):", e.message));
await teacher.addInitScript(([host, room, keys]) => {
  sessionStorage.setItem("teacher-lock-skipped", "1");
  if (sessionStorage.getItem("seeded")) return;
  sessionStorage.setItem("seeded", "1");
  localStorage.setItem("lesson-plan-app", JSON.stringify({ version: 20, state: {
    syncConfig: { url: host, anonKey: "anon", roomId: room, pin: "1234", ...keys } } }));
}, [HOST, ROOM, TEST_KEYS]);

console.log("— The laptop pushes the room once —");
await teacher.goto(`${BASE}#/schedule`);
await teacher.waitForTimeout(1200);
await teacher.getByRole("button", { name: /Push schedule/ }).click();
await teacher.waitForTimeout(1500);
ok(!!db.rows.get(ROOM), "the room is live");

const screen = await ctx.newPage();
screen.on("pageerror", (e) => console.log("PAGEERROR(screen):", e.message));
await screen.goto(`${BASE}#/room-view?c=${CFG}`);
await screen.waitForTimeout(2500);
await screen.locator("[data-tab=rotations]").click();
await screen.waitForTimeout(800);
const before = await screen.locator("[data-group]").count();
ok(before > 0, `the screen is showing ${before} groups in the room`);

console.log("— Changing the rule reaches the screen with NO push —");
await teacher.goto(`${BASE}#/settings`);
await teacher.waitForTimeout(1200);
await teacher.locator('[data-tag-rule="genEd:out"]').click();
await teacher.waitForTimeout(1500);
ok(db.count("class-settings") === 1, "the setting was written on its own, without a Push");
const row = db.all().find((r) => r.state?.kind === "class-settings");
ok(row.state.awayRules.tags.genEd === true, "carrying the new answer");
ok(JSON.stringify(db.rows.get(ROOM).state.awayRules.tags.genEd) === "false",
   "while the pushed room still has the old one — which is the point");

// The screen polls every 60s; the fake clock lets that happen at once.
await screen.evaluate(() => window.dispatchEvent(new Event("focus")));
await ctx.clock.runFor(61_000);
await screen.waitForTimeout(1200);
const after = await screen.locator("[data-group]").count();
ok(after < before, `the screen followed it on its own poll (${before} → ${after})`);

console.log("— Clicking the preview moves an activity across —");
const inCol = teacher.locator('[data-preview="in"]');
const outCol = teacher.locator('[data-preview="out"]');
const firstIn = await inCol.locator("[data-preview-item]").first().getAttribute("data-preview-item");
await inCol.locator("[data-preview-item]").first().click();
await teacher.waitForTimeout(500);
ok((await outCol.innerText()).includes(firstIn), `"${firstIn}" moved out of the room`);
ok(!(await inCol.locator(`[data-preview-item="${firstIn}"]`).count()),
   "and is gone from the in-room column");

await outCol.locator(`[data-preview-item="${firstIn}"]`).first().click();
await teacher.waitForTimeout(500);
ok((await inCol.innerText()).includes(firstIn), "clicking it again brings it back");

console.log("— And it keeps the word lists as short as it can —");
await teacher.locator("button", { hasText: "Back to the defaults" }).click();
await teacher.waitForTimeout(400);
// Specials is out by NAME under the defaults, so bringing it in should
// drop the word rather than pin it on the other list.
await outCol.locator('[data-preview-item="Specials"]').first().click();
await teacher.waitForTimeout(500);
const rules = await teacher.evaluate(() =>
  JSON.parse(localStorage.getItem("lesson-plan-app")).state.awayRules);
ok(!rules.outWords.includes("Specials"), "the out-word was removed");
ok(!rules.inWords.includes("Specials"), "rather than a second pin being added to cancel it");

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
