import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
import { TEST_KEYS, fakeSupabase, linkParam } from "./fakesupa.mjs";
const BASE = "http://localhost:4403/App/";
const HOST = "https://fake.supabase.co";
const ROOM = "22222222-3333-4444-8555-666666666666";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ FAIL: " + m); } };
const FACE = "data:image/svg+xml;base64," + Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#0af"/></svg>'
).toString("base64");
const CFG = linkParam({ url: HOST, anonKey: "anon", roomId: ROOM }, "view");

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" });
const ctx = await browser.newContext();
const db = fakeSupabase(ctx, { host: HOST });
await ctx.clock.install({ time: new Date("2026-09-14T09:30:00") });

// A teacher with a live room, pictures sent, and a passcode set.
const teacher = await ctx.newPage();
teacher.on("pageerror", (e) => console.log("PAGEERROR(teacher):", e.message));
await teacher.addInitScript(([host, room, face, keys]) => {
  sessionStorage.setItem("teacher-lock-skipped", "1");
  if (sessionStorage.getItem("seeded")) return;
  sessionStorage.setItem("seeded", "1");
  localStorage.setItem("lesson-plan-app", JSON.stringify({ version: 20, state: {
    syncConfig: { url: host, anonKey: "anon", roomId: room, pin: "1234", ...keys },
    studentPhotos: { avery: face, blake: face },
  }}));
}, [HOST, ROOM, FACE, TEST_KEYS]);
await teacher.goto(`${BASE}#/data`);
await teacher.waitForTimeout(900);
if ((await teacher.locator("[data-class-link]").count()) === 0) {
  await teacher.locator("summary, button", { hasText: "Para sync" }).first().click();
  await teacher.waitForTimeout(500);
}

console.log("— The view-only link is offered before anything is sent —");
ok(await teacher.locator("[data-class-view-copy]").count() === 1,
   "the copy button is there with no pictures uploaded yet");

await teacher.locator("[data-class-pass]").fill("open sesame");
await teacher.locator("[data-class-send]").click();
await teacher.waitForTimeout(3500);
await teacher.locator("button", { hasText: "Push" }).first().click().catch(() => {});
await teacher.waitForTimeout(1200);
ok(db.count("class-photo") === 2, "two faces are up on the passcode link");

console.log("— It opens with no passcode and no login —");
const door = await ctx.newPage();
door.on("pageerror", (e) => console.log("PAGEERROR(door):", e.message));
await door.goto(`${BASE}#/room-view?c=${CFG}`);
await door.waitForTimeout(2500);
ok(await door.locator("[data-passcode]").count() === 0, "no passcode is asked for");
const body = await door.locator("body").innerText();
ok(await door.locator("input[type=password]").count() === 0 &&
   await door.locator("button[type=submit]").count() === 0,
   "and there is no gate of any other kind to get past");
ok(/Who is here/.test(body), "the morning meeting is straight there");
ok(await door.locator("[data-view-only]").count() === 1, "and it says it is view only");

console.log("— No photographs travel to it —");
const imgs = await door.locator("[data-face]").evaluateAll((e) => e.map((x) => x.tagName));
ok(imgs.length > 0, `the children are on it (${imgs.length})`);
ok(imgs.every((t) => t !== "IMG"), "every face is initials — no picture is fetched without the passcode");

console.log("— A child just touches —");
const card = door.locator("[data-attend]").first();
const who = await card.getAttribute("data-attend");
ok((await card.getAttribute("data-state")) === "waiting", `${who} starts not in yet`);
ok(await card.isEnabled(), "their card is live, not disabled");
await card.click();
await door.waitForTimeout(700);
ok((await card.getAttribute("data-state")) === "here", "one touch signs them in");
ok(db.count("attendance") === 1, "and it reached the room");
ok(db.all().find((r) => r.state?.kind === "attendance").state.present.length === 1,
   "with that child marked present");

console.log("— But signing someone OUT is not on this screen —");
ok(await door.locator("[data-away-toggle]").count() === 0, "there is no away button");
ok(/teacher's screen/.test(await door.locator("[data-signin-only]").innerText()),
   "and it says where that is done");

console.log("— It reaches the teacher's laptop —");
await teacher.goto(`${BASE}#/classroom`);
await teacher.waitForTimeout(2500);
ok((await teacher.locator(`[data-attend="${who}"]`).getAttribute("data-state")) === "here",
   `${who} shows as signed in there too`);
ok(await teacher.locator("[data-away-toggle]").count() > 0,
   "and the teacher's own screen still has the away buttons");

console.log("— Rotations are on it too —");
await door.locator("[data-tab=rotations]").click();
await door.waitForTimeout(900);
const groups = await door.locator("[data-group]").count();
ok(groups > 0, `groups are drawn (${groups})`);
ok((await door.locator("[data-group] img[data-face]").count()) === 0,
   "still with no photographs on them");

console.log("— The demo opens it as well —");
const demo = await ctx.newPage();
await demo.goto(`${BASE}?demo=1#/room-view`);
await demo.waitForTimeout(2000);
const demoBody = await demo.locator("body").innerText();
ok(/Who is here/.test(demoBody), "the demo view-only screen loads");
ok(await demo.locator("[data-away-toggle]").count() === 0, "with no away button there either");

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
