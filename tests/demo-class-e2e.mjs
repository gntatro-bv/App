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
const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" });
const c = await b.newContext({ viewport: { width: 1400, height: 1000 } });
await c.route("**/rest/v1/**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: "[]" }));
const p = await c.newPage();
await p.clock.install({ time: new Date("2026-09-15T09:20:00") });
await p.goto(`${BASE}?demo=1#/classroom`);
await p.waitForTimeout(1800);
let body = await p.locator("body").innerText();
ok(/Who is here/.test(body), "the morning meeting loads in the demo");
ok(REAL.filter((n) => new RegExp(`\\b${n}\\b`).test(body)).length === 0, "no real names");
const imgs = await p.locator('[data-face]').evaluateAll((e) => e.map((x) => x.tagName));
ok(imgs.filter((t) => t === "IMG").length > 0, `some children have a face (${imgs.filter((t)=>t==="IMG").length} of ${imgs.length})`);
ok(imgs.filter((t) => t !== "IMG").length > 0, "and some show initials, so both paths are visible");
await p.goto(`${BASE}?demo=1#/rotations`);
await p.waitForTimeout(1500);
body = await p.locator("body").innerText();
ok(REAL.filter((n) => new RegExp(`\\b${n}\\b`).test(body)).length === 0, "no real names on the rotation board");
const cards = await p.locator("[data-group]").count();
ok(cards > 0, `the demo has rotations to show (${cards} groups)`);
ok(/min/.test(body), "with a countdown");
console.log("— Adults have faces on the rotation cards —");
const leaders = await p.locator("[data-group] header img[data-face]").count();
const leaderInitials = await p.locator("[data-group] header span[data-face]").count();
ok(leaders > 0, `whoever is running a group shows their photograph (${leaders})`);
ok(leaderInitials > 0, `and an adult without one falls back to initials (${leaderInitials})`);

await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
