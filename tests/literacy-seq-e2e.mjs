import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
const BASE = "http://localhost:4403/App/";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ FAIL: " + m); } };

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" });
const ctx = await browser.newContext({ viewport: { width: 1100, height: 950 } });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR:", e.message));
page.on("dialog", (d) => d.accept());
await page.addInitScript(() => sessionStorage.setItem("teacher-lock-skipped", "1"));
const store = () => page.evaluate(() =>
  JSON.parse(localStorage.getItem("lesson-plan-app") ?? '{"state":{}}').state);

console.log("— It is reachable from home —");
await page.goto(BASE);
await page.waitForTimeout(1200);
ok(await page.locator("[data-nav-literacy]").count() === 1, "there is a Literacy link on the home screen");
await page.locator("[data-nav-literacy]").click();
await page.waitForTimeout(800);
ok(/Scope & sequence/.test(await page.locator("h1").innerText()), "and it opens the scope and sequence");

console.log("— It starts empty, and says so —");
ok(await page.locator("[data-skill]").count() === 0, "no sequence is assumed");
ok(/No sequence loaded/.test(await page.locator("body").innerText()),
   "the page says so rather than looking broken");

console.log("— Loading the 95% sequence —");
await page.locator("[data-load-95]").click();
await page.waitForTimeout(700);
const n = await page.locator("[data-skill]").count();
ok(n === 119, `all 119 steps are there (${n})`);
const body = await page.locator("body").innerText();
for (const step of ["t", "Closed Syllable", "ck /k/ (LSRASV)", "FLOSS rule",
                    "Wild Old Words – ild, ind, old, olt, ost, oll",
                    "Wicked 'W' – war, wor", "Schwa a – medial position", "ch /k/"])
  ok(body.includes(step), `"${step}" is in it`);
ok(await page.locator('[data-skill="t"]').count() === 1, "the first step is t, as on the checklist");

console.log("— Concepts are marked as having no card —");
const conceptCount = await page.locator("[data-skill]", { hasText: "concept — no card" }).count();
ok(conceptCount === 23, `23 of them are concepts rather than cards (${conceptCount})`);
ok(/concept — no card/.test(
     await page.locator('[data-skill="Closed Syllable"]').innerText()),
   "Closed Syllable is one of them");
ok(!/concept — no card/.test(await page.locator('[data-skill="sh /sh/"]').innerText()),
   "while sh is a card");

console.log("— Nothing is in play until the pointer is set —");
ok(/Nothing is in play yet/.test(await page.locator("[data-in-play]").innerText()),
   "the page says so");

console.log("— The pointer decides what the drills see —");
await page.locator('[data-set-pointer="sh /sh/"]').click();
await page.waitForTimeout(400);
const inPlay = await page.locator("[data-in-play]").innerText();
ok(/29 of 119 skills/.test(inPlay), `it counts the skills in play (${inPlay.split("\n")[0]})`);
// 29 steps, of which Closed Syllable has no card, and q/x/qu dedupe later.
ok(/cards to drill/.test(inPlay), "and the cards they come to");
ok(/vowels/.test(inPlay), "including how many are vowels");
ok(await page.locator('[data-skill="sh /sh/"][data-in="yes"]').count() === 1,
   "the marked skill is in play");
ok(await page.locator('[data-skill="ck /k/ (LSRASV)"][data-in="no"]').count() === 1,
   "and what comes after it is not");

console.log("— Moving the pointer moves the line —");
await page.locator('[data-set-pointer="a-e"]').click();
await page.waitForTimeout(400);
ok(await page.locator('[data-skill="ck /k/ (LSRASV)"][data-in="yes"]').count() === 1,
   "marking further on brings the skills between into play");
ok(/43 of 119/.test(await page.locator("[data-in-play]").innerText()),
   "and the count follows");

console.log("— The sequence is the teacher's to change —");
await page.locator('[data-skill="ch/tch"] button', { hasText: "Edit" }).click();
await page.waitForTimeout(300);
await page.locator("[data-edit-cards]").fill("ch tch");
await page.waitForTimeout(400);
const skills = (await store()).litSkills;
ok(skills.find((s) => s.label === "ch/tch").cards.join() === "ch,tch",
   "cards can be edited");
ok(skills.length === 119, "without changing the length of the sequence");

console.log("— And it survives a reload —");
await page.reload();
await page.waitForTimeout(1200);
ok(await page.locator("[data-skill]").count() === 119, "the sequence is still there");

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
