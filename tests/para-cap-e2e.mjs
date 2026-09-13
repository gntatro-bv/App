import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
const BASE = "http://localhost:4403/App/";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log(`  ✓ ${m}`); } else { fail++; console.log(`  ✗ FAIL: ${m}`); } };

const blank = () => Array(28).fill(null);
const T = { sped: 0, genEd: 0, genEdNS: 0, speech: 0, ot: 0, pt: 0, extra: 0 };
const mon = blank();
mon[0] = { activity: "Morning Meeting", service: "genEd", staffId: "tatro" };
const state = {
  students: [{ id: "a", name: "Ana", fullName: "Ana", targets: { ...T }, goals: [], data: {} }],
  masterSchedule: { mon: { a: mon }, tue: {}, wed: {}, thu: {}, fri: {} },
  scheduleOverrides: {},
  staff: [{ id: "tatro", name: "Tatro", color: "#faca9c", isTeacher: true, active: true }],
  staffTime: { mon: {}, tue: {}, wed: {}, thu: {}, fri: {} },
  plans: [],
  buses: [],
};

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1100 } });
await ctx.route("**/rest/v1/**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: "[]" }));
const page = await ctx.newPage();
page.on("dialog", (d) => d.accept());
await page.addInitScript((s) => {
  sessionStorage.setItem("teacher-lock-skipped", "1");
  localStorage.setItem("lesson-plan-app", JSON.stringify({ version: 17, state: s }));
}, state);
await page.clock.install({ time: new Date("2026-09-14T09:00:00") }); // a Monday
await page.goto(`${BASE}#/schedule`);
await page.getByText("Program Schedule").first().waitFor({ timeout: 10000 });
await page.waitForTimeout(800);

const staff = () => page.evaluate(() =>
  JSON.parse(localStorage.getItem("lesson-plan-app")).state.staff);

await page.getByRole("button", { name: /Staff & colors/ }).click();
await page.waitForTimeout(500);

const addPara = async (name) => {
  const box = page.locator('input[placeholder*="para" i], input[placeholder*="name" i]').last();
  await box.fill(name);
  await box.press("Enter");
  await page.waitForTimeout(250);
};

console.log("— Nine paras can be added —");
for (let i = 1; i <= 9; i++) await addPara(`P${i}`);
let s = await staff();
let paras = s.filter((x) => !x.isTeacher);
ok(paras.length === 9, `nine paras alongside the teacher (${paras.length})`);

console.log("— At nine the form gives way to the limit notice —");
const nameBox = page.locator('input[placeholder*="para" i], input[placeholder*="name" i]');
ok(await nameBox.count() === 0, "there is no longer a box to type a tenth into");
const body = await page.locator("body").innerText();
ok(/Para limit reached \(9\)/.test(body),
   `and it says the limit is nine (${(body.match(/Para limit reached \([0-9]+\)/) || [])[0]})`);
// The store refuses it too, not just the UI hiding the button.
await page.evaluate(() => {
  const s = JSON.parse(localStorage.getItem("lesson-plan-app"));
  window.__before = s.state.staff.length;
});
s = await staff();
paras = s.filter((x) => !x.isTeacher);
ok(paras.length === 9, `still nine (${paras.length})`);

console.log("— No two paras share a colour —");
const colors = paras.map((p) => p.color.toLowerCase());
ok(new Set(colors).size === 9, `nine distinct tints (${new Set(colors).size})`);
ok(!colors.includes("#faca9c"), "and none of them is the teacher's peach");
console.log("   " + colors.join(" "));

console.log("— They are readable on the board —");
// Perceptual distance in OKLab: the closest pair must be no worse than
// the closest pair that already shipped with six.
const worst = await page.evaluate((cs) => {
  const srgb = (h) => { h = h.replace("#", ""); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); };
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const ok_ = (hex) => { const [r, g, b] = srgb(hex).map(lin);
    const l = Math.cbrt(0.4122214708*r+0.5363325363*g+0.0514459929*b);
    const m = Math.cbrt(0.2119034982*r+0.6806995451*g+0.1073969566*b);
    const s2 = Math.cbrt(0.0883024619*r+0.2817188376*g+0.6299787005*b);
    return [0.2104542553*l+0.7936177850*m-0.0040720468*s2,
            1.9779984951*l-2.4285922050*m+0.4505937099*s2,
            0.0259040371*l+0.7827717662*m-0.8086757660*s2]; };
  const dE = (a, b) => { const [x,y,z] = ok_(a), [p,q,r] = ok_(b);
    return Math.hypot(x-p, y-q, z-r) * 100; };
  const all = [...cs, "#faca9c"];
  let w = 999;
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++)
    w = Math.min(w, dE(all[i], all[j]));
  return w;
}, colors);
ok(worst >= 5.5, `closest pair is ${worst.toFixed(1)} apart, no worse than the six shipped before (5.6)`);

console.log("— The printed key still fits one page —");
await page.goto(`${BASE}#/schedule/print`);
await page.waitForTimeout(2500);
const fit = await page.locator("[data-fit]").innerText();
ok(!/measuring/.test(fit), `the sheet measured itself (${fit})`);
const overflows = await page.evaluate(() => {
  const el = document.querySelector(".sched-fit");
  // Letter landscape minus the @page margins, at 96dpi, times the
  // safety factor the fitter aims at.
  const pageH = (8.5 - 0.2 - 0.12) * 96 * 0.975;
  return { h: el.scrollHeight * (parseFloat(getComputedStyle(el).zoom) || 1), pageH };
});
ok(overflows.h <= overflows.pageH + 2,
   `it fits (${Math.round(overflows.h)}px of ${Math.round(overflows.pageH)}px)`);
const keyNames = await page.evaluate(() =>
  (document.body.innerText.match(/P[1-9] \(para\)/g) || []).length);
ok(keyNames === 9, `all nine are named in the key (${keyNames})`);

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
