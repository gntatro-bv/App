import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
const BASE = "http://localhost:4403/App/";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log(`  ✓ ${m}`); } else { fail++; console.log(`  ✗ FAIL: ${m}`); } };
// The classroom the demo must never show. In this repo those slots hold
// the seeded pseudonyms; on a teacher's laptop they hold real children,
// and the sweep is the same either way — the demo has its own people.
const REAL = ["Avery", "Blake", "Casey", "Devon", "Emery", "Finley",
              "Harper", "Jordan", "Quinn", "Tatro", "Morse",
              "Para 1", "Para 2", "Para 3", "Para 4", "Para 5"];
const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" });
const ctx = await browser.newContext({ viewport: { width: 1200, height: 1000 } });
await ctx.route("**/rest/v1/**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: "[]" }));
const page = await ctx.newPage();
await page.goto(`${BASE}?demo=1#/schedule/check`);
await page.waitForTimeout(2000);
const body = await page.locator("body").innerText();
ok(/Schedule check/.test(body), "the check page loads in the demo");
const leaks = REAL.filter((n) => new RegExp(`\\b${n}\\b`).test(body));
ok(leaks.length === 0, `no real names on it (${leaks.join(", ") || "clean"})`);
const findings = await page.locator("[data-finding]").count();
ok(findings > 0, `the demo classroom has something to show (${findings} findings)`);
const kinds = await page.locator("[data-check-group]").evaluateAll(
  (e) => e.map((x) => x.getAttribute("data-check-group")));
ok(kinds.length >= 2, `across more than one kind of check (${kinds.join(", ")})`);
ok(/real schedule/.test(body), "and says it is checking the real week, not a test");
// The button on the schedule page carries the same count.
await page.goto(`${BASE}?demo=1#/schedule`);
await page.waitForTimeout(1500);
const label = await page.locator("[data-check-link]").innerText();
ok(/Check/.test(label), `the toolbar button is there in the demo (${label})`);
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
