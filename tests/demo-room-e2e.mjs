import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
const BASE = "http://localhost:4403/App/";
const REAL = ["Avery","Blake","Casey","Devon","Emery","Finley","Harper","Jordan","Quinn","Tatro","Morse"];
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ FAIL: " + m); } };
const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" });
const ctx = await browser.newContext();
await ctx.clock.install({ time: new Date("2026-09-14T09:30:00") });
const p = await ctx.newPage();
p.on("pageerror", (e) => console.log("PAGEERROR:", e.message));

console.log("— The classroom link opens in the demo —");
await p.goto(`${BASE}?demo=1#/room`);
await p.waitForTimeout(2000);
let body = await p.locator("body").innerText();
ok(!/needs the link from the teacher/.test(body), "the demo gets past the link gate");
ok(!/Passcode/.test(body), "and past the passcode, since a demo has no room to lock");
ok(/Who is here/.test(body), "the morning meeting is showing");
ok(REAL.filter((n) => new RegExp(`\\b${n}\\b`).test(body)).length === 0, "no real names on it");

const imgs = await p.locator("[data-face]").evaluateAll((e) => e.map((x) => x.tagName));
ok(imgs.filter((t) => t === "IMG").length > 0, `faces came through the demo's stand-in (${imgs.filter((t)=>t==="IMG").length})`);

console.log("— Signing in works with no server behind it —");
const card = p.locator("[data-attend]").first();
ok((await card.getAttribute("data-state")) === "waiting", "nobody starts signed in");
await card.click();
await p.waitForTimeout(500);
ok((await card.getAttribute("data-state")) === "here", "the tap signs them in");
ok(!!(await p.evaluate(() => localStorage.getItem("sped-demo-attendance"))), "and it round-trips through the demo's own store");

console.log("— Rotations too —");
await p.locator("[data-tab=rotations]").click();
await p.waitForTimeout(800);
body = await p.locator("body").innerText();
ok(REAL.filter((n) => new RegExp(`\\b${n}\\b`).test(body)).length === 0, "no real names on the rotation tab");
const groups = await p.locator("[data-group]").count();
ok(groups > 0, `the demo has groups to show (${groups})`);

console.log("— The real classroom is untouched —");
ok((await p.evaluate(() => localStorage.getItem("lesson-plan-app"))) === null, "the teacher's own storage slot was never written");

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
