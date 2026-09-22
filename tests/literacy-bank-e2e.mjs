import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
const BASE = "http://localhost:4403/App/";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ FAIL: " + m); } };

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" });
const ctx = await browser.newContext({ viewport: { width: 1150, height: 950 } });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR:", e.message));
await page.addInitScript(() => sessionStorage.setItem("teacher-lock-skipped", "1"));
const store = () => page.evaluate(() =>
  JSON.parse(localStorage.getItem("lesson-plan-app") ?? '{"state":{}}').state);

await page.goto(`${BASE}#/literacy`);
await page.waitForTimeout(1200);
await page.locator("[data-load-95]").click();
await page.waitForTimeout(600);

console.log("— The word bank splits words as you type them —");
await page.locator('[data-lit-tab="words"]').click();
await page.waitForTimeout(400);
await page.locator("[data-new-word]").fill("ship chest night map");
await page.locator("button", { hasText: "+ Add" }).click();
await page.waitForTimeout(700);
ok(await page.locator("[data-word]").count() === 4, "four words went in at once");
const ship = page.locator('[data-word="ship"]');
const segs = await ship.locator("[data-seg]").allInnerTexts();
ok(segs.join("·") === "sh·i·p", `ship is sh-i-p, not s-h-i-p (${segs.join("·")})`);
const night = await page.locator('[data-word="night"] [data-seg]').allInnerTexts();
ok(night.join("·") === "n·igh·t", `igh is one grapheme (${night.join("·")})`);

console.log("— Tags are derived, and correctable —");
let st = await store();
const shipWord = st.litWords.find((w) => w.text === "ship");
ok(shipWord.skillIds.length === 3, "ship carries three skills without anything being typed");
ok(shipWord.segments.every((s) => s.text), "and every letter is accounted for");
await page.locator('[data-edit-word="ship"]').click();
await page.waitForTimeout(300);
ok(await page.locator('[data-seg-skill="ship:0"]').count() === 1,
   "each part can be reassigned");

console.log("— The pointer decides which words a child may see —");
await page.locator('[data-lit-tab="sequence"]').click();
await page.waitForTimeout(300);
await page.locator('[data-set-pointer="sh /sh/"]').click();
await page.waitForTimeout(300);
await page.locator('[data-lit-tab="words"]').click();
await page.waitForTimeout(400);
ok((await page.locator('[data-word="ship"]').getAttribute("data-in-play")) === "yes",
   "ship is in play at sh");
ok((await page.locator('[data-word="night"]').getAttribute("data-in-play")) === "no",
   "night is not — igh is 30 steps further on");
ok(await page.locator('[data-word="night"] [data-out-of-play]').count() === 1,
   "and it says so on the word");

console.log("— Filtering by skill —");
const shOption = await page.locator("[data-word-filter] option")
  .filter({ hasText: "sh /sh/" }).first().getAttribute("value");
await page.locator("[data-word-filter]").selectOption(shOption);
await page.waitForTimeout(400);
const listed = await page.locator("[data-word]").allTextContents();
ok(listed.length === 1 && listed[0].includes("ship"),
   `only the SH words (${listed.length})`);

console.log("— The vowel cap is a setting —");
await page.locator('[data-lit-tab="settings"]').click();
await page.waitForTimeout(400);
ok(await page.locator("[data-vowel-cap]").count() >= 5, "there is a choice of caps");
ok((await page.locator('[data-vowel-cap="0"]').getAttribute("aria-pressed")) === "true",
   "uncapped by default, as the spec describes");
ok(await page.locator("[data-cap-warning]").count() === 1,
   "with a warning, because this sequence has dozens of vowel cards");
await page.locator('[data-vowel-cap="4"]').click();
await page.waitForTimeout(400);
ok((await store()).litVowelCap === 4, "picking one saves it");
ok(await page.locator("[data-cap-warning]").count() === 0, "and the warning goes");

console.log("— And so are the other three, which had nowhere to live —");
ok(await page.locator("[data-band]").count() === 4, "the four priority bands are listed");
const first = await page.locator("[data-band]").first().getAttribute("data-band");
await page.locator("[data-band]").nth(1).locator("[data-band-up]").click();
await page.waitForTimeout(400);
ok((await store()).litPriorityOrder[0] !== first, "and can be reordered");
await page.locator('[data-presentation="priority"]').click();
await page.waitForTimeout(300);
ok((await store()).litPresentation === "priority", "presentation can be switched");
await page.locator("[data-vowel]").first().click();
await page.waitForTimeout(300);
ok((await store()).litVowelFocus.length === 1, "and specific vowels ticked");

console.log("— It all survives a reload —");
await page.reload();
await page.waitForTimeout(1200);
st = await store();
ok(st.litWords.length === 4 && st.litVowelCap === 4, "words and settings are kept");

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
