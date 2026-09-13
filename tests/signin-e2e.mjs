import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
const BASE = "http://localhost:4403/App/";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ FAIL: " + m); } };

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" });
const ctx = await browser.newContext();
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR:", e.message));
await page.addInitScript(() => sessionStorage.setItem("teacher-lock-skipped", "1"));

console.log("— Everyone starts the day not in yet —");
await page.goto(`${BASE}#/classroom`);
await page.waitForTimeout(900);
const cards = page.locator("[data-attend]");
const n = await cards.count();
ok(n > 0, `the roster is on the screen (${n})`);
const states = await cards.evaluateAll((els) => els.map((e) => e.dataset.state));
ok(states.every((s) => s === "waiting"), "nobody is signed in before anyone taps");
ok(/0 signed in/.test(await page.locator("body").innerText()), "the count says nobody yet");
ok(new RegExp(`${n} to go`).test(await page.locator("body").innerText()), `and ${n} to go`);

console.log("— A tap means present —");
const first = cards.first();
const name = await first.getAttribute("data-attend");
await first.click();
await page.waitForTimeout(250);
ok((await first.getAttribute("data-state")) === "here", `${name} tapped in`);
ok(/1 signed in/.test(await page.locator("body").innerText()), "the count moved");

console.log("— Tapping again does NOT sign them out —");
await first.click();
await page.waitForTimeout(250);
ok((await first.getAttribute("data-state")) === "here", "a second tap leaves them here");
ok(/1 signed in/.test(await page.locator("body").innerText()), "and the count is unchanged");

console.log("— Not signed in is not the same as away —");
const absentIds = await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("lesson-plan-app")).state;
  return { absent: raw.absentByDate, present: raw.presentByDate };
});
ok(Object.keys(absentIds.absent).length === 0, "nobody was marked absent by a sign-in");
ok(Object.values(absentIds.present).flat().length === 1, "one sign-in was recorded");

console.log("— The adult marks someone away —");
const away = page.locator(`[data-away-toggle="${name}"]`);
await away.click();
await page.waitForTimeout(250);
ok((await first.getAttribute("data-state")) === "away", `${name} is away`);
const after = await page.evaluate(() => JSON.parse(localStorage.getItem("lesson-plan-app")).state);
ok(Object.values(after.absentByDate).flat().length === 1, "and that DID mark them absent");
ok(Object.values(after.presentByDate).flat().length === 0, "the sign-in was retracted, so the card can't read both");

console.log("— Signing in again brings a late arrival back —");
await first.click();
await page.waitForTimeout(250);
ok((await first.getAttribute("data-state")) === "here", "tapping clears the away mark");

console.log("— The board still shows a full class before anyone taps —");
const p2 = await ctx.newPage();
await p2.addInitScript(() => sessionStorage.setItem("teacher-lock-skipped", "1"));
await p2.goto(`${BASE}#/rotations`);
await p2.waitForTimeout(900);
const body2 = await p2.locator("body").innerText();
ok(!/Absent today/.test(body2) || !new RegExp(`Absent today[\\s\\S]{0,200}${name}`).test(body2), "an unsigned child is not listed absent on the rotation screen");

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
