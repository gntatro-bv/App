import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
import { fakeSupabase, openWith } from "./fakesupa.mjs";

/**
 * A room set up before encryption, moved onto it.
 *
 * The old setup put everything in tables that anyone holding a link could
 * read, so the first thing that matters is that the updated app sends
 * NOTHING from an old config — not the daily backup, not a schedule edit,
 * not a pull. Then the one button: everything goes up sealed under a new
 * room, the old links stop opening, and the new ones carry only the keys
 * their own screen needs.
 */
const BASE = "http://localhost:4403/App/";
const HOST = "https://fake.supabase.co";
const OLD_ROOM = "11111111-2222-4333-8444-555555555555";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ FAIL: " + m); } };

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" });
const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: "http://localhost:4403" });
let calls = 0;
ctx.on("request", (r) => { if (r.url().startsWith(HOST)) calls++; });

const teacher = await ctx.newPage();
teacher.on("pageerror", (e) => console.log("PAGEERROR(teacher):", e.message));
await teacher.addInitScript(([host, room]) => {
  sessionStorage.setItem("teacher-lock-skipped", "1");
  if (sessionStorage.getItem("seeded")) return;
  sessionStorage.setItem("seeded", "1");
  localStorage.setItem("lesson-plan-app", JSON.stringify({
    version: 18,
    // Exactly what a config saved before the update looks like: a room
    // and a backup id, and no keys at all.
    state: {
      syncConfig: {
        url: host, anonKey: "anon", roomId: room, pin: "4217",
        backupId: "99999999-8888-4777-8666-555555555555",
      },
    },
  }));
}, [HOST, OLD_ROOM]);

const store = () =>
  teacher.evaluate(() => JSON.parse(localStorage.getItem("lesson-plan-app")).state);
const openSync = async () => {
  if ((await teacher.locator("[data-upgrade], [data-cleanup-sql]").count()) === 0) {
    await teacher.locator("summary, button", { hasText: "Para sync" }).first().click();
    await teacher.waitForTimeout(500);
  }
};

console.log("— An old config sends nothing at all —");
await teacher.goto(`${BASE}#/data`);
await teacher.waitForTimeout(2500);
await teacher.goto(`${BASE}#/schedule`);
await teacher.waitForTimeout(8000); // past the schedule sender's 6s wait
ok(calls === 0, `no request reached the database (${calls})`);
await teacher.goto(`${BASE}#/data`);
await teacher.waitForTimeout(800);
ok(await teacher.locator("[data-needs-upgrade]").count() === 1, "the panel says a security update is needed");
await openSync();
const card = teacher.locator("[data-upgrade]");
ok(await card.count() === 1, "and explains it");
ok(/anyone holding one of your\s+links could read every record/.test(await card.innerText()),
   "in plain words, including what was wrong");
ok(await teacher.locator("button", { hasText: "Copy para link" }).count() === 0,
   "no link can be copied from the old room");

console.log("— Pressed before the database is ready, nothing changes —");
await teacher.locator("[data-upgrade-go]").click();
await teacher.waitForTimeout(1500);
ok(/Nothing was changed/.test(await teacher.locator("body").innerText()), "it says nothing was changed");
ok((await store()).syncConfig.roomId === OLD_ROOM && !(await store()).syncConfig.roomKey,
   "and the config is still the old one");

console.log("— With the setup script run, one press moves the room —");
const db = fakeSupabase(ctx, { host: HOST });
await teacher.locator("[data-upgrade-go]").click();
await teacher.waitForTimeout(2500);
const cfg = (await store()).syncConfig;
ok(!!cfg.roomKey && !!cfg.viewKey && !!cfg.ownerKey && !!cfg.backupKey, "the config now holds its keys");
ok(cfg.roomId !== OLD_ROOM, "under a new room");
ok(cfg.backupId !== "99999999-8888-4777-8666-555555555555", "and a new backup id");
ok(await teacher.locator("[data-needs-upgrade]").count() === 0, "the warning is gone");
ok(/Encrypted sync is on/.test(await teacher.locator("body").innerText()), "it says so");

console.log("— What reached the server is ciphertext —");
const wire = JSON.stringify([...db.raw.values()]);
ok(db.raw.has(cfg.roomId) && db.raw.has(cfg.backupId), "the room and the backup went up");
ok(db.count("teacher-backup") === 0 && db.all().every((r) => r.state === undefined),
   "and the test's own keys open none of it — it was sealed with keys made on the laptop");
for (const word of ["Avery", "Blake", "4217", "fullName"])
  ok(!wire.includes(word), `"${word}" is not readable on the server`);
const backupBlob = db.raw.get(cfg.backupId).data;
ok(openWith(cfg.roomKey, backupBlob) === null && openWith(cfg.viewKey, backupBlob) === null,
   "the backup does not open with either link key");
const backup = JSON.parse(openWith(cfg.backupKey, backupBlob) ?? "null");
ok(backup?.kind === "teacher-backup" && backup.payload?.state?.students?.length > 0,
   "only the backup key opens it");
ok(!backup?.payload?.state?.syncConfig?.backupKey && !backup?.payload?.state?.syncConfig?.roomKey,
   "and the keys are not inside it");

console.log("— The new links carry only their own keys —");
await openSync();
await teacher.locator("button", { hasText: "Copy para link" }).click();
const paraLink = await teacher.evaluate(() => navigator.clipboard.readText());
await teacher.locator("button", { hasText: "Copy schedule board link" }).click();
const boardLink = await teacher.evaluate(() => navigator.clipboard.readText());
const decode = (l) => JSON.parse(Buffer.from(l.split("c=")[1], "base64").toString());
const p = decode(paraLink), b = decode(boardLink);
ok(p.r === cfg.roomId && p.x === cfg.roomKey && p.v === cfg.viewKey, "the para link: the room and its keys");
ok(b.v === cfg.viewKey && !b.x, "the board link: the view key only");
for (const l of [paraLink, boardLink])
  ok(!l.includes(cfg.ownerKey) && !l.includes(cfg.backupKey) && !l.includes(cfg.backupId),
     "neither carries the owner key, the backup key or the backup id");
ok(paraLink.indexOf("#") < paraLink.indexOf("c="), "the keys sit after the #, which is never sent to a server");

console.log("— The new para link works; an old one does not —");
const phone = await ctx.newPage();
phone.on("pageerror", (e) => console.log("PAGEERROR(phone):", e.message));
await phone.goto(paraLink.replace(/^.*#/, `${BASE}#`));
await phone.waitForTimeout(2000);
const phoneText = await phone.locator("body").innerText();
ok(/Enter the room PIN/.test(phoneText) && !/isn't live|needs the link/.test(phoneText),
   "the new link opens the room, as far as its PIN gate");
await phone.locator("input").first().fill("4217");
await phone.keyboard.press("Enter");
await phone.waitForTimeout(1200);
ok(!/Enter the room PIN/.test(await phone.locator("body").innerText()),
   "and the right PIN — read out of the sealed room — lets the para in");
const oldPhone = await (await browser.newContext()).newPage();
const oldParam = Buffer.from(JSON.stringify({ u: HOST, k: "anon", r: OLD_ROOM })).toString("base64");
await oldPhone.goto(`${BASE}#/para-entry?c=${oldParam}`);
await oldPhone.waitForTimeout(1500);
ok(/needs the link from your teacher/.test(await oldPhone.locator("body").innerText()),
   "an old link asks for the new one");

console.log("— The clean-up script is offered —");
ok(await teacher.locator("[data-cleanup-sql]").count() === 1, "a button copies it");
await teacher.locator("[data-cleanup-sql]").click();
ok(/drop table if exists public\.rooms/.test(await teacher.evaluate(() => navigator.clipboard.readText())),
   "and it deletes the two old tables");

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
