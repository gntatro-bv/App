import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
import { createHash } from "node:crypto";
import { TEST_KEYS, fakeSupabase, sealWith } from "./fakesupa.mjs";

/**
 * The morning meeting, rotation and classroom-link screens are gone, and
 * face photos with them. A laptop that used them still has their data in
 * local storage and their sealed rows in the cloud: the v25 migration
 * drops the one, and the next sync deletes the other.
 */
const BASE = "http://localhost:4403/App/";
const HOST = "https://fake.supabase.co";
const ROOM = "11111111-2222-4333-8444-555555555555";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ FAIL: " + m); } };

// The row ids the app derives for the classroom namespace (photoRowId).
const rowId = (what) => {
  const b = [...createHash("sha256").update(`sped-planner-classroom:${ROOM}:${what}`).digest().subarray(0, 16)];
  b[6] = (b[6] & 0x0f) | 0x50;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = b.map((n) => n.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};
const owner = createHash("sha256").update(TEST_KEYS.ownerKey).digest("hex");
const FACE = "data:image/png;base64,iVBORw0KGgo=";

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" });
const ctx = await browser.newContext({ viewport: { width: 1300, height: 900 } });
const db = fakeSupabase(ctx, { host: HOST });
const put = (what, value) =>
  db.raw.set(rowId(what), { data: sealWith(TEST_KEYS.viewKey, JSON.stringify(value)), owner });
put("key", { kind: "classroom", check: "x", count: 2, sentAt: "" });
put("settings", { kind: "class-settings", updatedAt: "" });
put("face:avery", { kind: "class-photo", blob: "x" });
put("face:teacher", { kind: "class-photo", blob: "x" });
// The room itself, which the cleanup must leave alone.
db.raw.set(ROOM, { data: sealWith(TEST_KEYS.roomKey, JSON.stringify({ pin: "1234", paras: [], students: [], pushedAt: "" })), owner });
const classroomRows = () =>
  ["key", "settings", "face:avery", "face:teacher"].filter((w) => db.raw.has(rowId(w))).length;

const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR:", e.message));
await page.addInitScript(([host, room, keys, face]) => {
  sessionStorage.setItem("teacher-lock-skipped", "1");
  if (sessionStorage.getItem("seeded")) return;
  sessionStorage.setItem("seeded", "1");
  localStorage.setItem("lesson-plan-app", JSON.stringify({ version: 24, state: {
    syncConfig: { url: host, anonKey: "anon", roomId: room, pin: "1234", ...keys },
    studentPhotos: { avery: face },
    staffPhotos: { teacher: face },
    classLink: { passcode: "open sesame", sentAt: "", count: 2 },
    presentByDate: { "2026-10-14": ["avery"] },
    absentByDate: { "2026-10-14": ["blake"] },
    meetingPanels: { attendance: true, today: true },
    awayRules: { tags: {}, inWords: [], outWords: [] },
  }}));
}, [HOST, ROOM, TEST_KEYS, FACE]);

console.log("— Before: the cloud still holds the classroom rows —");
ok(classroomRows() === 4, "four sealed classroom rows up there");

await page.goto(`${BASE}#/data`);
await page.waitForTimeout(3500);
const state = await page.evaluate(() => JSON.parse(localStorage.getItem("lesson-plan-app")));

console.log("— The laptop's copy is cleaned —");
ok(state.version === 25, `the store moved to version 25 (${state.version})`);
for (const k of ["studentPhotos", "staffPhotos", "classLink", "presentByDate", "meetingPanels", "awayRules"])
  ok(!(k in state.state), `${k} is gone`);
ok(!JSON.stringify(state).includes("open sesame"), "the old passcode is nowhere in storage");
ok(!JSON.stringify(state).includes("iVBORw0KGgo"), "and no photo is either");
ok(state.state.absentByDate?.["2026-10-14"]?.includes("blake"), "absences are kept");

console.log("— And the cloud copy is deleted on the first sync —");
ok(classroomRows() === 0, `no classroom rows left (${classroomRows()})`);
ok((state.state.classroomCleanup ?? []).length === 0, "and nothing is left on the to-delete list");
ok(db.raw.has(ROOM), "the room the board and paras use is untouched");

console.log("— The screens are gone —");
await page.goto(`${BASE}#/`);
await page.waitForTimeout(800);
const home = await page.locator("body").innerText();
ok(!/Morning meeting|Rotations/.test(home), "no morning meeting or rotations buttons on the home page");
await page.goto(`${BASE}#/settings`);
await page.waitForTimeout(800);
ok(!/Morning meeting screen|out of the room/i.test(await page.locator("body").innerText()),
   "and no classroom settings");
await page.goto(`${BASE}#/students`);
await page.waitForTimeout(800);
ok(!/Add photo/.test(await page.locator("body").innerText()), "no photo pickers on the Students page");

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
