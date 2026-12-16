import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
const BASE = "http://localhost:4403/App/";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ FAIL: " + m); } };

/**
 * A test schedule is a whole week, so it gets printed as one: Monday to
 * Friday, a page each, every page marked TEST — a printed draft left on
 * a desk is otherwise indistinguishable from the real thing.
 *
 * Pages are counted off a real PDF, not the DOM: a sheet that fits on
 * screen and spills onto a second page on paper passes every DOM check.
 */
const pages = (buf) => (buf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length;

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
const p = await ctx.newPage();
p.on("pageerror", (e) => console.log("PAGEERROR:", e.message));
p.on("dialog", (d) => d.accept("Q3"));
await p.addInitScript(() => {
  sessionStorage.setItem("teacher-lock-skipped", "1");
  window.__prints = 0;
  window.print = () => { window.__prints++; };
});
await p.goto(`${BASE}?demo=1#/schedule`);
await p.waitForTimeout(1500);

console.log("— The real schedule offers the week too —");
ok(await p.locator("[data-print-week]").count() === 1, "a Print week button beside Print today");
ok(await p.locator("[data-test-print-week]").count() === 0, "and no test-bar button outside a test");

console.log("— Inside a test, every day prints —");
await p.click("[data-test-toggle]");
await p.waitForTimeout(300);
await p.click("text=+ New test");
await p.waitForTimeout(800);
ok(await p.locator("[data-test-print-week]").count() === 1, "the test bar has Print every day");
await p.click("[data-test-print-week]");
await p.waitForTimeout(2500);
const m = await p.evaluate(() => ({
  sheets: [...document.querySelectorAll("[data-sheet]")].map((s) => s.dataset.sheet),
  titles: [...document.querySelectorAll("[data-sheet] h1")].map((h) => h.innerText),
  prints: window.__prints,
}));
ok(m.sheets.join() === "mon,tue,wed,thu,fri", `a sheet for each weekday (${m.sheets.join(", ")})`);
ok(m.titles.every((t) => /TEST/i.test(t) && t.includes("Q3")), "every sheet says it is the test, by name");
ok(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"].every((d, i) => m.titles[i].includes(d)),
   "and names its own day");
ok(m.titles.every((t) => !/\d{1,2},? \d{4}|Dec|Jan/.test(t)), "a plain weekday, not a date");
ok(m.prints === 1, "the print dialog opens once, after every sheet is fitted");

for (const orient of ["landscape", "portrait"]) {
  await p.click(`[data-orient=${orient}]`);
  await p.waitForTimeout(1200);
  const pdf = await p.pdf({ format: "Letter", landscape: orient === "landscape", printBackground: true, preferCSSPageSize: true });
  ok(pages(pdf) === 5, `${orient}: five pages on paper, one a day (${pages(pdf)})`);
}
await p.click("[data-orient=landscape]");

console.log("— Print today is still one page —");
await p.click("text=Back to editing");
await p.waitForTimeout(800);
await p.click("text=Print today");
await p.waitForTimeout(2000);
ok(await p.locator("[data-sheet]").count() === 1, "one sheet");
const today = await p.pdf({ format: "Letter", landscape: true, printBackground: true, preferCSSPageSize: true });
ok(pages(today) === 1, `and one page (${pages(today)})`);

console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
