import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
import { fakeSupabase } from "./fakesupa.mjs";
const BASE = "http://localhost:4403/App/";
const HOST = "https://fake.supabase.co";
const ROOM = "33333333-4444-4555-8666-777777777777";
const CFG = Buffer.from(JSON.stringify({ u: HOST, k: "anon", r: ROOM })).toString("base64");
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ FAIL: " + m); } };

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" });

/**
 * An installed Android app launches at the manifest's start_url — "./",
 * with no hash. That is exactly where the c= config lives, so this is
 * the launch that used to strand a para on the teacher's page.
 */
const launchBare = async (ctx) => {
  const p = await ctx.newPage();
  await p.goto(BASE);
  await p.waitForTimeout(1500);
  return p;
};

for (const [label, link, expect] of [
  ["the para page", `#/para-entry?c=${CFG}`, "#/para-entry"],
  ["the schedule board", `#/board?c=${CFG}`, "#/board"],
  ["the classroom screen", `#/room?c=${CFG}`, "#/room"],
  ["the view-only screen", `#/room-view?c=${CFG}`, "#/room-view"],
]) {
  console.log(`— A device opened on ${label} comes back to it —`);
  const ctx = await browser.newContext();
  fakeSupabase(ctx, { host: HOST });
  const first = await ctx.newPage();
  first.on("pageerror", (e) => console.log("PAGEERROR:", e.message));
  await first.goto(`${BASE}${link}`);
  await first.waitForTimeout(1800);
  await first.close();

  const again = await launchBare(ctx);
  const hash = await again.evaluate(() => window.location.hash);
  ok(hash.startsWith(expect), `an icon launch lands on ${label} (${hash.slice(0, 24)}…)`);
  ok(/c=/.test(hash), "with the config still on it");
  const body = await again.locator("body").innerText();
  ok(!/ask the teacher for the link|needs the link from the teacher/i.test(body),
     "and never asks for a link it was already given");
  await ctx.close();
}

console.log("— A teacher's own laptop is left alone —");
{
  const ctx = await browser.newContext();
  fakeSupabase(ctx, { host: HOST });
  const p = await ctx.newPage();
  await p.addInitScript(() => {
    sessionStorage.setItem("teacher-lock-skipped", "1");
    localStorage.setItem("lesson-plan-app", JSON.stringify({ version: 20, state: {
      syncConfig: { url: "https://fake.supabase.co", anonKey: "a", roomId: "r", pin: "1" } } }));
  });
  // The teacher opens the board once to check it, as they would.
  await p.goto(`${BASE}#/board?c=${CFG}`);
  await p.waitForTimeout(1500);
  await p.goto(BASE);
  await p.waitForTimeout(1200);
  const hash = await p.evaluate(() => window.location.hash);
  ok(hash === "" || hash === "#/" , `their own app still opens on its home ("${hash}")`);
  await ctx.close();
}

console.log("— A demo link is never hijacked —");
{
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  await p.goto(`${BASE}#/para-entry?c=${CFG}`);
  await p.waitForTimeout(1200);
  await p.goto(`${BASE}?demo=1`);
  await p.waitForTimeout(1200);
  const hash = await p.evaluate(() => window.location.hash);
  ok(!hash.includes("c="), `the demo opens clean ("${hash}")`);
  await ctx.close();
}

console.log("— A device that never saw a link is unaffected —");
{
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  await p.addInitScript(() => sessionStorage.setItem("teacher-lock-skipped", "1"));
  await p.goto(BASE);
  await p.waitForTimeout(1200);
  ok((await p.evaluate(() => window.location.hash)) !== "#/para-entry",
     "a fresh browser opens the app normally");
  await ctx.close();
}

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
