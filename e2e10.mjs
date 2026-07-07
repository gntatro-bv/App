import { chromium } from "playwright-core";

const base = "http://localhost:4183/App/";
const SUPA = "https://fake-project.supabase.co";
const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium" });

const db = { rooms: new Map(), entries: [] };
let entryId = 1;
async function fakeSupabase(route) {
  const req = route.request();
  const url = new URL(req.url());
  const path = url.pathname;
  const method = req.method();
  const respond = (body, status = 200) =>
    route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
  if (path.endsWith("/rest/v1/rooms")) {
    if (method === "POST") {
      for (const r of JSON.parse(req.postData())) db.rooms.set(r.id, r);
      return respond([]);
    }
    const row = db.rooms.get(url.searchParams.get("id")?.replace("eq.", ""));
    return respond(row ? [{ state: row.state }] : []);
  }
  if (path.endsWith("/rest/v1/entries")) {
    if (method === "POST") {
      for (const r of JSON.parse(req.postData()))
        db.entries.push({ ...r, id: entryId++, created_at: new Date(Date.now() + entryId).toISOString() });
      return respond([]);
    }
    let rows = db.entries.filter((e) => e.room_id === url.searchParams.get("room_id")?.replace("eq.", ""));
    const gt = url.searchParams.get("created_at")?.replace("gt.", "");
    if (gt) rows = rows.filter((e) => e.created_at > decodeURIComponent(gt));
    const para = url.searchParams.get("para_name")?.replace("eq.", "");
    if (para) rows = rows.filter((e) => e.para_name === decodeURIComponent(para));
    const date = url.searchParams.get("date")?.replace("eq.", "");
    if (date) rows = rows.filter((e) => e.date === date);
    return respond(rows.sort((a, b) => (a.created_at < b.created_at ? -1 : 1)));
  }
  return respond({ error: "not found" }, 404);
}

let fails = 0;
const check = (name, ok) => { console.log(`${ok ? "PASS" : "FAIL"}: ${name}`); if (!ok) fails++; };
const shots = "/tmp/claude-0/-home-user-App/08b5fcab-c3f6-5b44-a4c8-67792c5f532b/scratchpad";
const today = new Date().toISOString().slice(0, 10);

const teacher = await browser.newContext({ permissions: ["clipboard-read", "clipboard-write"] });
const tp = await teacher.newPage();
await tp.route(`${SUPA}/**`, fakeSupabase);
tp.on("pageerror", (e) => console.log("TEACHER PAGEERROR:", e.message));
const state = () => tp.evaluate(() => JSON.parse(localStorage.getItem("lesson-plan-app"))?.state);

await tp.goto(base);
await tp.waitForSelector("text=SPED Planner");

// ---- v9 migration seeds buses/specials ----
await tp.click('a[href="#/schedule"]');
await tp.waitForSelector("text=Program Schedule");
// mutate once so persisted state exists on this fresh profile
await tp.click("text=👥 Staff & colors");
await tp.locator('section:has-text("Staff & colors") input[type="checkbox"]').first().check(); // Carol
await tp.click("text=👥 Staff & colors");
await tp.click("text=🚌 Buses & specials");
let s = await state();
check("v9: buses seeded", s.buses.length === 6 && s.buses[0].label === "Bus 312" && s.buses[0].riders === "Dylan");
check("v9: specials seeded", s.specials.length === 4 && s.specials[0].label === "A Day");
check("room info: editable panel", (await tp.locator("text=🤸 Specials").count()) === 1);
await tp.click("text=🚌 Buses & specials"); // close

// ---- staff lunch/plan strip ----
await tp.click("button:text-is('Monday')");
await tp.waitForSelector("text=Staff lunch & plan");
check("strip: teacher + active paras rows", (await tp.locator("tbody tr:has-text('Tatro ★')").count()) === 1 && (await tp.locator("section tbody tr:has-text('Carol')").count()) >= 1);
// paint teacher lunch (2 slots) + plan (4 slots)
const strip = tp.locator("section:has-text('Staff lunch & plan')");
const tRow = strip.locator("tr", { has: tp.locator("td:text('Tatro ★')") });
async function paintCells(row, from, to) {
  const cells = row.locator("td");
  await (await cells.nth(from)).hover(); await tp.mouse.down();
  for (let i = from; i <= to; i++) await (await cells.nth(i)).hover();
  await tp.mouse.up();
}
// brush = Lunch (default); teacher row cells are 1-indexed after name col
await paintCells(tRow, 13, 14); // 2 slots = 30 min lunch
await strip.locator("button:text-is('Plan (teacher)')").click();
await paintCells(tRow, 21, 24); // 4 slots = 60 min plan
s = await state();
const tSlots = s.staffTime.mon.tatro;
check("strip: lunch painted 30", tSlots.filter((x) => x === "lunch").length === 2);
check("strip: plan painted 60", tSlots.filter((x) => x === "plan").length === 4);
check("strip: teacher shows ✓✓", (await tRow.locator("text=L 30/30✓").count()) === 1 && (await tRow.locator("text=P 60/60✓").count()) === 1);
// Carol short warning (no lunch painted)
const cRow = strip.locator("tr", { has: tp.locator("section td:text-is('Carol')") });
check("strip: para short warning", (await strip.locator("text=L 0/30⚠").count()) >= 1);

// ---- break log ----
// make today a school day: term start earlier
await tp.goto(base + "#/year/calendar");
await tp.waitForSelector("text=School Calendar");
await tp.locator('section:has-text("Term") input[type="date"]').first().fill("2026-06-29");
// quarter ends
await tp.locator("label:has-text('End of Q1') input").fill("2026-10-09");
await tp.locator("label:has-text('End of Q2') input").fill("2026-12-18");
s = await state();
check("quarters: saved", JSON.stringify(s.calendar.quarterEnds) === JSON.stringify(["2026-10-09","2026-12-18"]));

await tp.goto(base + "#/breaks");
await tp.waitForSelector("text=Lunch & Plan Log");
check("log: scheduled full today (Tue uses tue strip = empty → short)", (await tp.locator("text=⚠ short").count()) >= 1);
// today row: mark lunch missed (click twice: got→missed)
const todayRow = tp.locator("tr", { has: tp.locator("text=Today") }).first();
// tri: first click got, second missed
const lunchBtn = tp.locator("tbody tr").first().locator("button").first();
await lunchBtn.click(); await lunchBtn.click();
const planBtn = tp.locator("tbody tr").first().locator("button").nth(1);
await planBtn.click(); // got
await tp.locator("tbody tr").first().locator("input").fill("Covered for Carol, no sub");
s = await state();
const todayLog = s.breakLog[today];
check("log: lunch missed recorded", todayLog?.lunch === "missed" && todayLog?.plan === "got");
check("log: note saved", todayLog?.note === "Covered for Carol, no sub");
check("log: tally counts", (await tp.locator("text=lunches missed").count()) === 1 &&
  (await tp.locator(".text-2xl:text-is('1')").count()) >= 1);
await tp.screenshot({ path: shots + "/breaklog.png", clip: { x: 0, y: 0, width: 1280, height: 620 } });

// ---- print today: emulate print media, one page-ish ----
await tp.goto(base + "#/schedule");
await tp.waitForSelector("text=Program Schedule");
await tp.emulateMedia({ media: "print" });
// print header hidden on screen, shown in print — and toolbars hidden
check("print: legend/key visible", (await tp.locator("text=SLP / OT / PT").isVisible()));
check("print: toolbar hidden", !(await tp.locator("button:text-is('🖌 Paint')").isVisible()));
check("print: minutes dashboard hidden", !(await tp.locator("text=Weekly service minutes").first().isVisible()));
await tp.emulateMedia({ media: "screen" });

// ---- sync + para done-today separation ----
await tp.goto(base + "#/data");
await tp.waitForSelector("text=Data Tracker");
await tp.click("text=🔗 Para sync");
await tp.fill('input[placeholder="https://xxxx.supabase.co"]', SUPA);
await tp.fill('input[placeholder="eyJ…"]', "fake-key");
await tp.fill('input[placeholder="e.g. 4217"]', "4217");
await tp.click("button:text-is('Save')");
check("sync: hide-scored toggle on by default", await tp.locator("label:has-text('separate') input").isChecked());
await tp.click("button:text('Push names & goals')");
await tp.waitForSelector("text=Pushed —");
s = await state();
const roomId = s.syncConfig.roomId;
check("push: hideScored in room state", db.rooms.get(roomId).state.hideScored === true);

// teacher enters Maggie goal 1 today → mirrored entry
await tp.click("button:text-is('Maggie')");
await tp.waitForSelector("th:text('Final Phoneme Isolation')");
const firstInput = tp.locator("tbody tr").first().locator("input").first();
await firstInput.fill("90");
await firstInput.blur();
await tp.waitForTimeout(300);
check("mirror: teacher entry hit sync table", db.entries.some((e) => e.para_name === "Tatro" && e.value === 90));

// para link
await tp.click("button:text('Copy para link')");
const paraLink = await tp.evaluate(() => navigator.clipboard.readText());

// para context
const para = await browser.newContext();
const pp = await para.newPage();
await pp.route(`${SUPA}/**`, fakeSupabase);
pp.on("pageerror", (e) => console.log("PARA PAGEERROR:", e.message));
await pp.goto(paraLink.replace(/^.*?#/, base + "#"));
await pp.waitForSelector("text=Enter the room PIN");
await pp.fill('input[inputmode="numeric"]', "4217");
await pp.click("button:text-is('Enter')");
await pp.waitForSelector("text=Who are you?");
await pp.click("button:text-is('Carol')");
await pp.waitForSelector("text=Score Entry");
await pp.click("button:text-is('Maggie')");
await pp.waitForSelector("text=Already scored today");
check("para: teacher-scored goal in done section",
  (await pp.locator("section:has-text('Already scored today') >> text=Final Phoneme Isolation").count()) === 1 &&
  (await pp.locator("text=90% · Tatro").count()) === 1);
check("para: done goal has no input box",
  (await pp.locator("label:has-text('Final Phoneme Isolation') input").count()) === 0);
// enter one of the remaining goals → moves to done
await pp.locator('input[type="number"]').first().fill("65");
await pp.click("button:text('Save Maggie')");
await pp.waitForSelector("text=✓ Saved 1 score");
check("para: own entry moves goal to done",
  (await pp.locator("section:has-text('Already scored today') >> text=Onset-Rime Blending").count()) === 1);
await pp.screenshot({ path: shots + "/para-done.png" });

// teacher toggles OFF, pushes → para sees all inline after refresh
await tp.locator("label:has-text('separate') input").uncheck();
await tp.click("button:text('Push names & goals')");
await tp.waitForSelector("text=Pushed —");
await pp.click("text=Refresh names & goals");
await pp.waitForSelector("text=Score Entry");
await pp.click("button:text-is('Maggie')");
await pp.waitForTimeout(400);
check("toggle off: goals back inline with logged note",
  (await pp.locator("text=Already scored today").count()) === 0 &&
  (await pp.locator("text=✓ logged today: 90% · Tatro").count()) === 1);

// teacher pull skips own mirrored entries but merges Carol's
await tp.click("button:text('Pull new scores')");
await tp.waitForSelector("text=Merged 1 new score");
s = await state();
const maggie = s.students.find((x) => x.id === "maggie");
check("pull: Carol's merged w/ attribution, own not re-attributed",
  maggie.dataBy[maggie.goals[1].id][today] === "Carol" &&
  maggie.dataBy[maggie.goals[0].id]?.[today] === undefined);

// ---- parent report ----
await tp.click("a:text('👪 Parent report')");
await tp.waitForSelector("text=Maggie's Progress Update");
check("report: quarter picker present", (await tp.locator("select option").count()) === 3);
check("report: friendly summary", (await tp.locator("text=/practiced this 1 time/").count()) >= 1);
check("report: chart rendered", (await tp.locator("svg polyline, svg circle").count()) >= 1);
await tp.screenshot({ path: shots + "/parent-report.png", fullPage: true });

await browser.close();
console.log(fails === 0 ? "\nALL PASS" : `\n${fails} FAILURES`);
process.exit(fails ? 1 : 0);
