import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
const BASE = "http://localhost:4403/App/";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ FAIL: " + m); } };

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" });
const ctx = await browser.newContext({ viewport: { width: 1200, height: 950 } });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR:", e.message));
page.on("dialog", (d) => d.accept(d.type() === "prompt" ? "Lesson 1" : undefined));
await page.addInitScript(() => sessionStorage.setItem("teacher-lock-skipped", "1"));
const store = () => page.evaluate(() =>
  JSON.parse(localStorage.getItem("lesson-plan-app") ?? '{"state":{}}').state);

console.log("— It is not a thing of its own any more —");
await page.goto(BASE);
await page.waitForTimeout(1200);
ok(await page.locator("[data-nav-literacy]").count() === 0,
   "there is no standalone Literacy button on the home screen");

console.log("— It is a choice when a group is set up —");
await page.goto(`${BASE}#/year`);
await page.waitForTimeout(1200);
ok(await page.locator('[data-course-format="literacy"]').count() === 1,
   "the course form offers a structured literacy format");
ok(await page.locator('[data-course-format="standard"]').count() === 1,
   "alongside ordinary lessons");
ok((await page.locator('[data-course-format="standard"]').getAttribute("aria-pressed")) === "true",
   "and ordinary is what a course still is by default");

console.log("— An ordinary course is unchanged —");
await page.locator('input[placeholder*="New course name"]').fill("Plain group");
await page.locator("button", { hasText: "Create course" }).click();
await page.waitForTimeout(1000);
ok(await page.locator("[data-course-literacy]").count() === 0,
   "no literacy chip on it");
let st = await store();
ok(!st.courses.find((c) => c.name === "Plain group").literacy,
   "and nothing literacy in the data");

console.log("— A structured literacy course —");
await page.goto(`${BASE}#/year`);
await page.waitForTimeout(1000);
await page.locator('input[placeholder*="New course name"]').fill("Reading group A");
await page.locator('[data-course-format="literacy"]').click();
await page.locator("button", { hasText: "Create course" }).click();
await page.waitForTimeout(1200);
st = await store();
const course = st.courses.find((c) => c.name === "Reading group A");
ok(!!course.literacy, "the course is marked as structured literacy");
ok(course.literacy.throughSkillId === null,
   "with no pointer yet — it has not been told where the group is working");
const chip = page.locator("[data-course-literacy]");
ok(await chip.count() === 1, "the course page carries a literacy chip");
ok(/Set the scope & sequence/.test(await chip.innerText()),
   "which asks for the pointer while there isn't one");

console.log("— The sequence opens from the course, carrying it —");
await chip.click();
await page.waitForTimeout(1000);
ok(/Reading group A/.test(await page.locator("body").innerText()),
   "the scope and sequence page knows which group it was opened for");
ok(await page.locator("[data-load-95]").count() === 1, "and offers the 95% sequence");
await page.locator("[data-load-95]").click();
await page.waitForTimeout(600);
await page.locator('[data-set-pointer="sh /sh/"]').click();
await page.waitForTimeout(500);
st = await store();
ok(st.courses.find((c) => c.name === "Reading group A").literacy.throughSkillId ===
   st.litSkills.find((s) => s.label === "sh /sh/").id,
   "marking a step sets THIS group's pointer");
ok(!st.courses.find((c) => c.name === "Plain group").literacy,
   "and leaves the other group alone");

console.log("— Back on the course, it says where the group is —");
await page.goto(`${BASE}#/course/${course.id}`);
await page.waitForTimeout(1000);
ok(/sh \/sh\/ · 29 of 119/.test(await page.locator("[data-course-literacy]").innerText()),
   `the chip names the skill and the position (${await page.locator("[data-course-literacy]").innerText()})`);

console.log("— Its lessons are the fourteen components —");
const before = (await store()).courses.find((c) => c.id === course.id).items.length;
ok(await page.locator("[data-lit-lesson-note]").count() === 1,
   "there is no template to pick, and the form says why");
await page.locator('input[placeholder="Lesson title"]').fill("Lesson 1");
await page.locator("button", { hasText: /Add lesson/ }).first().click();
await page.waitForTimeout(1200);
st = await store();
const items = st.courses.find((c) => c.id === course.id).items;
ok(items.length === before + 1, "a lesson was added");
const sections = items[items.length - 1].sections.map((s) => s.name);
ok(sections.length === 14, `with fourteen sections (${sections.length})`);
ok(sections[0] === "Handwriting" && sections[13] === "Reading",
   `in the order the lesson runs them (${sections[0]} … ${sections[13]})`);
ok(sections.includes("Phonological awareness") && sections.includes("Red words"),
   "including the ones only a literacy lesson has");

console.log("— While an ordinary course's lessons are untouched —");
const plain = (await store()).courses.find((c) => c.name === "Plain group");
await page.goto(`${BASE}#/course/${plain.id}`);
await page.waitForTimeout(1000);
ok(await page.locator("[data-lit-lesson-note]").count() === 0,
   "an ordinary course still picks a template");
await page.locator('input[placeholder="Lesson title"]').fill("Lesson 1");
await page.locator("button", { hasText: /Add lesson/ }).first().click();
await page.waitForTimeout(1200);
st = await store();
const plainItems = st.courses.find((c) => c.id === plain.id).items;
const plainSections = plainItems[plainItems.length - 1].sections.map((s) => s.name);
ok(plainSections.length !== 14 || plainSections[0] !== "Handwriting",
   `it still uses its template (${plainSections.length} sections)`);

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
