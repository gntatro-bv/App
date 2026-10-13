import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
import { TEST_KEYS, fakeSupabase } from "./fakesupa.mjs";
const BASE = "http://localhost:4403/App/";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log(`  ✓ ${m}`); } else { fail++; console.log(`  ✗ FAIL: ${m}`); } };

const FACE = "data:image/png;base64,iVBORw0KGgo" + "A".repeat(400);
const blank = () => Array(28).fill(null);
const T = { sped: 0, genEd: 0, genEdNS: 0, speech: 0, ot: 0, pt: 0, extra: 0 };
const kid = (id, n) => ({ id, name: n, fullName: n, targets: { ...T }, goals: [], data: {} });
const cell = (a, s, st) => ({ activity: a, service: s, staffId: st });

// Tuesday 9:20: Ana+Ben with Carol on Phonics (9:15-9:45, so 25 min left),
// Cass at Speech (out), Dee at Lunch (out).
const tue = { a: blank(), b: blank(), c: blank(), d: blank() };
for (const i of [2, 3, 4]) {
  tue.a[i] = cell("Phonics", "sped", "p1");
  tue.b[i] = cell("Phonics", "sped", "p1");
}
tue.c[2] = cell("Speech", "speech", undefined);
tue.d[2] = cell("Lunch", "extra", "p2");

const state = {
  students: [kid("a", "Ana"), kid("b", "Ben"), kid("c", "Cass"), kid("d", "Dee")],
  masterSchedule: { mon: {}, tue, wed: {}, thu: {}, fri: {} },
  scheduleOverrides: {},
  staff: [
    { id: "t", name: "Tatro", color: "#faca9c", isTeacher: true, active: true },
    { id: "p1", name: "Carol", color: "#ff52d1", active: true },
    { id: "p2", name: "Dee", color: "#78dd9c", active: true },
  ],
  staffTime: { mon: {}, tue: {}, wed: {}, thu: {}, fri: {} },
  plans: [],
  studentPhotos: { a: FACE },
  syncConfig: { url: "https://example.test", anonKey: "anon", pin: "1234", roomId: "11111111-2222-3333-4444-555555555555", ...TEST_KEYS },
};

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" });
const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
// Rows arrive sealed; the fake opens them with the test keys, so the
// check below is on what a para phone or the board would actually read.
const db = fakeSupabase(ctx, { host: "https://example.test" });
const page = await ctx.newPage();
page.on("dialog", (d) => d.accept());
await page.addInitScript((s) => {
  sessionStorage.setItem("teacher-lock-skipped", "1");
  localStorage.setItem("lesson-plan-app", JSON.stringify({ version: 18, state: s }));
}, state);
await page.clock.install({ time: new Date("2026-09-15T09:20:00") }); // Tuesday
await page.goto(`${BASE}#/classroom`);
await page.waitForTimeout(1200);

const store = () => page.evaluate(() =>
  JSON.parse(localStorage.getItem("lesson-plan-app")).state);

console.log("— Faces are the morning meeting —");
ok(await page.locator("[data-attend]").count() === 4, "every child has a card");
ok(/0 signed in/.test(await page.locator("[data-here-count]").innerText()),
   `the day starts with nobody signed in (${await page.locator("[data-here-count]").innerText()})`);
const photoEl = page.locator('[data-face="a"]');
ok(await photoEl.evaluate((e) => e.tagName) === "IMG", "Ana has her photo");
const initialEl = page.locator('[data-face="b"]');
ok(await initialEl.evaluate((e) => e.tagName) !== "IMG", "Ben, with no photo, falls back");
ok((await initialEl.innerText()).trim() === "BE", `to his initials (${(await initialEl.innerText()).trim()})`);

console.log("— A child's tap means present, an adult's button means away —");
await page.locator('[data-attend="Cass"]').click();
await page.waitForTimeout(500);
let st = await store();
ok((st.presentByDate["2026-09-15"] ?? []).includes("c"), "the tap is recorded as a sign-in");
ok(!(st.absentByDate["2026-09-15"] ?? []).includes("c"), "and NOT as an absence");
ok(/Here/.test(await page.locator('[data-attend="Cass"]').innerText()), "the card says Here");
await page.locator('[data-attend="Cass"]').click();
await page.waitForTimeout(400);
st = await store();
ok((st.presentByDate["2026-09-15"] ?? []).includes("c"), "tapping twice does not sign them back out");
// The corner button is the adult's: this is how Cass goes home, and the
// rest of the suite below expects her absent.
await page.locator('[data-away-toggle="Cass"]').click();
await page.waitForTimeout(400);
st = await store();
ok((st.absentByDate["2026-09-15"] ?? []).includes("c"), "the away button does mark the register");
ok(/Away/.test(await page.locator('[data-attend="Cass"]').innerText()), "and the card says Away");

console.log("— The rotation board builds groups from the schedule —");
await page.goto(`${BASE}#/rotations`);
await page.waitForTimeout(1200);
const cards = await page.locator("[data-group]").evaluateAll(
  (els) => els.map((e) => e.getAttribute("data-group")));
ok(cards.includes("Phonics"), `Phonics is a card (${cards.join(", ")})`);
const phonics = page.locator('[data-group="Phonics"]');
const text = await phonics.innerText();
ok(/Carol/.test(text), "with the adult running it named");
ok(/Ana/.test(text) && /Ben/.test(text), "and both children in it");
ok(/INT-R/.test(text) && !/\bsped\b/.test(text),
   "the service reads as its label, not the raw key");
// Slots 2-4 are 9:15-10:00, so at 9:20 the GROUP has 40 minutes left —
// four times the 10 minutes left of the slot we are standing in.
ok(/(39|40) min/.test(text),
   `the countdown follows the group's block, not the slot (${(text.match(/\d+ min/) || [])[0]})`);
ok(/until 10:00/.test(text), "ending when the block ends");
ok(await phonics.locator('[data-face="a"]').evaluate((e) => e.tagName) === "IMG",
   "Ana's photo is on the rotation card too");

console.log("— Out of the room —");
const away = await page.locator("[data-away]").evaluateAll(
  (els) => els.map((e) => e.getAttribute("data-away")));
ok(away.includes("Lunch"), `lunch is out of the room (${away.join(", ")})`);
ok(!cards.includes("Lunch"), "and is not a rotation card");
const body = await page.locator("body").innerText();
ok(/back 9:30/.test(body), "with a time they come back");
// Cass was signed out at the morning meeting, so she is absent rather
// than merely elsewhere — her Speech block is not listed as away.
ok(/absent today/i.test(body) && /Cass/.test(body),
   "the child signed out is listed absent, not out of the room");
ok(!away.includes("Speech"), "and her block is not shown as a pull-out");

console.log("— Photos never leave the device —");
db.raw.clear();
await page.goto(`${BASE}#/schedule`);
await page.waitForTimeout(1000);
await page.getByRole("button", { name: /Push schedule/ }).click();
await page.waitForTimeout(1500);
const pushed = db.all();
const sent = JSON.stringify(pushed);
ok(pushed.length > 0 && pushed.every((r) => r.state), `something was pushed, and it opens (${pushed.length} rows)`);
ok(!sent.includes("iVBORw0KGgo"), "no photo data in anything sent to paras or the board");
ok(!sent.includes("studentPhotos"), "and not even the field name");

console.log("— Nor into an export —");
const dl = page.waitForEvent("download");
await page.goto(`${BASE}#/`);
await page.waitForTimeout(900);
await page.getByRole("button", { name: /Save all data/ }).first().click();
const file = await dl;
const raw = await (await import("node:fs/promises")).readFile(await file.path(), "utf8");
ok(raw.length > 100, `the export was written (${Math.round(raw.length / 1024)} KB)`);
ok(!raw.includes("iVBORw0KGgo"), "the exported file carries no photograph");
ok(raw.includes('"students"'), "but does carry the rest of the data");

console.log("— Panels can be switched off —");
await page.goto(`${BASE}#/settings`);
await page.waitForTimeout(900);
await page.locator('[data-panel-toggle="attendance"]').uncheck();
await page.waitForTimeout(400);
await page.goto(`${BASE}#/classroom`);
await page.waitForTimeout(900);
ok(await page.locator('[data-panel="attendance"]').count() === 0,
   "the attendance panel is gone from the screen");
ok(await page.locator('[data-panel="today"]').count() === 1, "the day panel is still there");

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
