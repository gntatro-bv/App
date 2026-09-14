import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
const BASE = "http://localhost:4403/App/";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ FAIL: " + m); } };

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" });
const ctx = await browser.newContext({ viewport: { width: 1200, height: 1000 } });
// A Monday mid-morning, so there is a rotation on the screen to check.
await ctx.clock.install({ time: new Date("2026-09-14T09:30:00") });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR:", e.message));
await page.addInitScript(() => sessionStorage.setItem("teacher-lock-skipped", "1"));

const rules = () => page.evaluate(() =>
  JSON.parse(localStorage.getItem("lesson-plan-app")).state.awayRules);
const goSettings = async () => {
  await page.goto(`${BASE}#/settings`);
  await page.waitForTimeout(900);
};
const groupsNow = async () => {
  await page.goto(`${BASE}#/rotations`);
  await page.waitForTimeout(1000);
  // A card names every activity on it, since one adult running two
  // things is one card — so flatten before asking what is where.
  const names = (sel) =>
    page.locator(sel).evaluateAll((els, key) =>
      els.flatMap((x) => x.dataset[key].split(" + ")), sel === "[data-group]" ? "group" : "away");
  return { here: await names("[data-group]"), away: await names("[data-away]") };
};

console.log("— The panel is in Settings —");
await goSettings();
const sec = page.locator("[data-rotation-rules]");
ok(await sec.count() === 1, "the rotation section is there");
ok(/In the room/.test(await sec.innerText()), "with a choice per tag");
for (const k of ["sped", "genEd", "genEdNS", "speech", "ot", "pt", "extra"])
  ok(await page.locator(`[data-tag-rule="${k}:in"]`).count() === 1, `${k} can be set`);

console.log("— It opens on today's behaviour, unchanged —");
// Read off the panel rather than storage: nothing has been changed yet,
// so the store has not written, and what is on screen is the real claim.
const picked = async (k, dir) =>
  (await page.locator(`[data-tag-rule="${k}:${dir}"]`).getAttribute("aria-pressed")) === "true";
ok(await picked("speech", "out") && await picked("ot", "out") && await picked("pt", "out"),
   "speech, OT and PT start out of the room");
ok(await picked("sped", "in") && await picked("genEd", "in"),
   "INT-R and gen ed start in it");
ok(await page.locator('[data-word="out:Specials"]').count() === 1 &&
   await page.locator('[data-word="out:Lunch"]').count() === 1,
   "and the name list starts with the words that were hard-coded");
ok(await page.locator('[data-word^="in:"]').count() === 0, "with nothing pinned in");

console.log("— The preview shows the answer for the loaded week —");
const previewIn = await page.locator('[data-preview="in"]').innerText();
const previewOut = await page.locator('[data-preview="out"]').innerText();
ok(/Specials/.test(previewOut), "Specials is listed as out");
ok(/Math/.test(previewIn), "Math is listed as in");
ok(/Recess/.test(previewIn), "and Recess is in — which is the thing the preview exists to reveal");

console.log("— Moving a tag moves the rotation screen —");
const before = await groupsNow();
ok(before.here.length > 0, `there are groups in the room to start with (${before.here.length})`);
await goSettings();
await page.locator('[data-tag-rule="genEd:out"]').click();
await page.waitForTimeout(300);
ok((await rules()).tags.genEd === true, "the setting was saved");
const afterOut = await groupsNow();
ok(afterOut.here.length < before.here.length,
   `fewer groups are in the room (${before.here.length} → ${afterOut.here.length})`);
ok(afterOut.away.length > before.away.length,
   `and more are out of it (${before.away.length} → ${afterOut.away.length})`);

console.log("— A name can be pinned back in —");
const exiled = afterOut.away.find((a) => !before.away.includes(a));
if (exiled) {
  await goSettings();
  await page.locator('[data-word-add="in"]').fill(exiled);
  await page.locator('[data-word-add="in"]').press("Enter");
  await page.waitForTimeout(300);
  ok((await rules()).inWords.includes(exiled), `"${exiled}" was pinned in`);
  const back = await groupsNow();
  ok(back.here.includes(exiled), `and it is back in the room`);
  ok(!back.away.includes(exiled), "and no longer listed as out");
} else {
  ok(false, "expected a group to have moved out");
}

console.log("— A word can be removed —");
await goSettings();
await page.locator('[data-word-remove="out:Lunch"]').click();
await page.waitForTimeout(300);
ok(!(await rules()).outWords.includes("Lunch"), "Lunch is no longer an out word");
ok(/Lunch/.test(await page.locator('[data-preview="in"]').innerText()),
   "and the preview moves it in");

console.log("— And it all goes back —");
await page.locator("button", { hasText: "Back to the defaults" }).click();
await page.waitForTimeout(300);
const reset = await rules();
ok(reset.tags.genEd === false && reset.inWords.length === 0 && reset.outWords.includes("Lunch"),
   "the defaults are restored in one click");
const finalGroups = await groupsNow();
ok(finalGroups.here.length === before.here.length,
   `and the screen is exactly as it started (${finalGroups.here.length})`);

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
