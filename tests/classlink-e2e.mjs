import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
import { TEST_KEYS, fakeSupabase, linkParam } from "./fakesupa.mjs";
const BASE = "http://localhost:4403/App/";
const HOST = "https://fake.supabase.co";
const ROOM = "11111111-2222-4333-8444-555555555555";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ FAIL: " + m); } };

// A tiny but real data URL, so "did the plaintext travel?" is checkable.
const FACE = "data:image/svg+xml;base64," + Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#f0a"/></svg>'
).toString("base64");

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" });
const ctx = await browser.newContext();
const db = fakeSupabase(ctx, { host: HOST });
// A Monday in the middle of a Math block. The real container clock is a
// Sunday, when there is nothing scheduled and the rotation screen would
// have nothing to prove.
const WHEN = new Date("2026-09-14T09:30:00");
await ctx.clock.install({ time: WHEN });

const teacher = await ctx.newPage();
teacher.on("pageerror", (e) => console.log("PAGEERROR(teacher):", e.message));
await teacher.addInitScript(([host, room, face, keys]) => {
  sessionStorage.setItem("teacher-lock-skipped", "1");
  // addInitScript runs on every navigation, so without this guard it
  // re-seeds the store out from under the page it is testing.
  if (sessionStorage.getItem("seeded")) return;
  sessionStorage.setItem("seeded", "1");
  // Seeded one version back so migrate fills in the real roster; the
  // fields set here survive it.
  localStorage.setItem("lesson-plan-app", JSON.stringify({
    version: 18,
    state: {
      syncConfig: { url: host, anonKey: "anon", roomId: room, pin: "1234", ...keys },
      studentPhotos: { avery: face, blake: face, casey: face },
      // One adult too: their face has to travel by the same sealed route
      // and be findable by their real id on the far side.
      staffPhotos: { teacher: face },
    },
  }));
}, [HOST, ROOM, FACE, TEST_KEYS]);

console.log("— The teacher turns the classroom link on —");
const openSync = async (pg) => {
  await pg.goto(`${BASE}#/data`);
  await pg.waitForTimeout(900);
  if ((await pg.locator("[data-class-link]").count()) === 0) {
    await pg.locator("summary, button", { hasText: "Para sync" }).first().click();
    await pg.waitForTimeout(500);
  }
};
await openSync(teacher);
const panel = teacher.locator("[data-class-link]");
ok(await panel.count() === 1, "the classroom link panel is on the sync page");
ok(/only link that carries their\s+pictures/.test(await panel.innerText()), "it says plainly that this is the link with the pictures on it");

await teacher.locator("[data-class-pass]").fill("abc");
await teacher.locator("[data-class-send]").click();
await teacher.waitForTimeout(400);
ok(/at least 4/.test(await panel.innerText()), "a too-short passcode is refused");
ok(db.count("class-photo") === 0, "and nothing went up");

await teacher.locator("[data-class-pass]").fill("open sesame");
await teacher.locator("[data-class-send]").click();
await teacher.waitForTimeout(4000);
ok(db.count("class-photo") === 4, `three children and one adult went up (${db.count("class-photo")})`);
ok(db.count("classroom") === 1, "and the passcode check row");
ok(/4 pictures sent/.test(await panel.innerText()), "the panel counts the adult as well as the children");

console.log("— What actually travelled is ciphertext —");
const faces = db.all().filter((r) => r.state?.kind === "class-photo");
ok(faces.every((r) => !r.state.blob.includes("data:image")), "no face row contains a data URL");
ok(faces.every((r) => !r.state.blob.includes(FACE.slice(30, 60))), "nor any run of the original bytes");
ok(new Set(faces.map((r) => r.state.blob)).size === 4, "identical photos still seal differently, so the nonce is fresh each time");
ok(!JSON.stringify(db.all()).includes("open sesame"), "the passcode itself is nowhere on the server");

console.log("— The room the paras and the board poll still has no faces —");
await teacher.locator("button", { hasText: "Push" }).first().click().catch(() => {});
await teacher.waitForTimeout(1200);
const roomRow = db.rows.get(ROOM);
ok(!!roomRow, "the room was pushed");
ok(!JSON.stringify(roomRow?.state ?? {}).includes("data:image"), "and it carries no photograph");

console.log("— A room with no pictures in it needs no passcode —");
{
  const bare = linkParam({ url: HOST, anonKey: "anon", roomId: "99999999-2222-4333-8444-555555555555" }, "view");
  const plain = await ctx.newPage();
  await plain.goto(`${BASE}#/room?c=${bare}`);
  await plain.waitForTimeout(2000);
  const b = await plain.locator("body").innerText();
  ok(await plain.locator("[data-passcode]").count() === 0, "it does not ask for one");
  ok(/isn't live yet|Loading|Who is here/.test(b), "and it gets on with what it can show");
  await plain.close();
}

console.log("— The classroom screen wants the passcode —");
const link = await teacher.evaluate(() => {
  const el = document.querySelector("[data-class-copy]");
  return !!el;
});
ok(link, "the copy-link button appears once the pictures are up");

const cfgParam = linkParam({ url: HOST, anonKey: "anon", roomId: ROOM }, "view");
const screen = await ctx.newPage();
screen.on("pageerror", (e) => console.log("PAGEERROR(screen):", e.message));
await screen.goto(`${BASE}#/room?c=${cfgParam}`);
await screen.waitForTimeout(1200);
ok(await screen.locator("[data-passcode]").count() === 1, "it opens on a keypad, not the class");
ok(!(await screen.locator("body").innerText()).includes("Who is here"), "no faces before the passcode");

await screen.locator("[data-passcode]").fill("wrong one");
await screen.locator("button[type=submit]").click();
await screen.waitForTimeout(2500);
ok(await screen.locator("[data-wrong]").count() === 1, "a wrong passcode is rejected");
ok(await screen.locator("[data-passcode]").count() === 1, "and it stays locked");

await screen.locator("[data-passcode]").fill("open sesame");
await screen.locator("button[type=submit]").click();
await screen.waitForTimeout(3000);
ok(await screen.locator("[data-passcode]").count() === 0, "the right passcode opens it");
const screenBody = await screen.locator("body").innerText();
ok(/Who is here/.test(screenBody), "the morning meeting is there");
const imgs = await screen.locator("[data-face]").evaluateAll((els) => els.map((e) => e.tagName));
ok(imgs.filter((t) => t === "IMG").length === 3, `the three children's faces came through and were unsealed (${imgs.filter((t)=>t==="IMG").length})`);
ok(imgs.filter((t) => t !== "IMG").length > 0, "and the rest fall back to initials");

console.log("— A child signs in on the classroom screen —");
const card = screen.locator("[data-attend]").first();
const who = await card.getAttribute("data-attend");
ok((await card.getAttribute("data-state")) === "waiting", `${who} starts not in yet`);
await card.click();
await screen.waitForTimeout(600);
ok((await card.getAttribute("data-state")) === "here", "the tap signs them in");
ok(db.count("attendance") === 1, "and it was written to the room");
const att = db.all().find((r) => r.state?.kind === "attendance");
ok(att.state.present.length === 1, "with exactly one child present");

console.log("— And it reaches the teacher's laptop —");
await teacher.goto(`${BASE}#/classroom`);
await teacher.waitForTimeout(2500);
const tCard = teacher.locator(`[data-attend="${who}"]`);
ok((await tCard.getAttribute("data-state")) === "here", `${who} shows as signed in on the laptop too`);

console.log("— Rotations run off the pushed schedule —");
await screen.locator("[data-tab=rotations]").click();
await screen.waitForTimeout(600);
const rot = await screen.locator("body").innerText();
ok(!/Outside the school day/.test(rot), "it is inside the school day");
const groups = await screen.locator("[data-group]").count();
const awayC = await screen.locator("[data-away]").count();
ok(groups + awayC > 0, `groups were derived from the pushed blocks (${groups} here, ${awayC} away)`);
ok(/\d+ min/.test(rot), "each card counts down");
const faceCount = await screen.locator("[data-group] img[data-face]").count();
ok(faceCount > 0, `children's photographs made it onto the rotation cards (${faceCount})`);

console.log("— The linked screen sorts the room the teacher's way —");
{
  const pushedRules = db.rows.get(ROOM)?.state?.awayRules;
  ok(!!pushedRules, "the away rules travelled with the room");
  ok(pushedRules.tags.speech === true && pushedRules.tags.genEd === false,
     "carrying the teacher's own answers");
  ok(!!db.rows.get(ROOM)?.state?.schedule?.staffIds,
     "and the staff name→id map, without which an adult's face could not be found");
  const beforeHere = await screen.locator("[data-group]").count();
  // Move Gen Ed out on the laptop, push, and the classroom screen should
  // regroup to match rather than keeping its own idea of the room.
  await teacher.goto(`${BASE}#/settings`);
  await teacher.waitForTimeout(900);
  await teacher.locator('[data-tag-rule="genEd:out"]').click();
  await teacher.waitForTimeout(300);
  await openSync(teacher);
  await teacher.locator("button", { hasText: "Push" }).first().click().catch(() => {});
  await teacher.waitForTimeout(1200);
  ok(db.rows.get(ROOM)?.state?.awayRules?.tags?.genEd === true, "the change was pushed");
  await screen.reload();
  await screen.waitForTimeout(2500);
  await screen.locator("[data-tab=rotations]").click();
  await screen.waitForTimeout(800);
  const afterHere = await screen.locator("[data-group]").count();
  ok(afterHere < beforeHere, `the linked screen followed it (${beforeHere} → ${afterHere} in the room)`);
  // Put it back so the teardown below runs against the state it expects.
  await teacher.goto(`${BASE}#/settings`);
  await teacher.waitForTimeout(900);
  await teacher.locator("button", { hasText: "Back to the defaults" }).click();
  await teacher.waitForTimeout(300);
}

console.log("— Taking the pictures down —");
await openSync(teacher);
teacher.on("dialog", (d) => d.accept());
await teacher.locator("button", { hasText: "Take the pictures down" }).click();
await teacher.waitForTimeout(2500);
ok(db.count("class-photo") === 0, "every face row is gone");
ok(db.count("classroom") === 0, "and so is the passcode check");

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
