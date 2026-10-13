import { load, ok, section, done } from "./harness.mjs";
import { TEST_KEYS, fakeSupabase, openWith, sealWith } from "./fakesupa.mjs";

const sync = await load("src/lib/sync.ts");
const { snapshotForExport } = await load("src/lib/snapshot.ts");

// The fake answers Playwright routes; here the same handler answers fetch,
// so the app's real sync code talks to it over "HTTP" in-process.
const HOST = "https://fake.supabase.co";
let handler;
const db = fakeSupabase({ route: (_p, h) => (handler = h) }, { host: HOST });
globalThis.fetch = async (url, init = {}) => {
  let res;
  await handler({
    request: () => ({
      url: () => String(url),
      method: () => init.method ?? "GET",
      postDataJSON: () => (init.body ? JSON.parse(init.body) : null),
    }),
    fulfill: (r) => (res = r),
  });
  return new Response(res.body, { status: res.status, headers: { "Content-Type": "application/json" } });
};

const ROOM = "11111111-2222-4333-8444-555555555555";
const teacher = { url: HOST, anonKey: "anon", roomId: ROOM, pin: "4217", ...TEST_KEYS };
const para = sync.decodeParaConfig(
  sync.encodeParaLink(teacher, "https://app/").split("c=")[1],
);
const board = sync.decodeParaConfig(
  sync.encodeBoardLink(teacher, "https://app/").split("c=")[1],
);

const room = {
  pin: "4217",
  paras: ["Dana"],
  paraPins: { Dana: "9911" },
  students: [
    {
      id: "s1",
      name: "Zebulon",
      teacher: "Ms. Q",
      goals: [{ id: "g1", label: "Decodes CVC words", type: "percent", max: 100 }],
    },
  ],
  pushedAt: new Date().toISOString(),
  schedule: { date: "2026-10-13", blocks: [{ time: "9:00-9:30", student: "Zebulon", activity: "Reading" }] },
};

section("The room goes up sealed, in two copies");
await sync.pushRoomState(teacher, room);
const wire = JSON.stringify([...db.raw.values()]);
ok(db.raw.size === 2, `two rows: the room and the wall copy (${db.raw.size})`);
for (const word of ["Zebulon", "Decodes CVC", "4217", "9911", "Dana", "Reading"])
  ok(!wire.includes(word), `"${word}" appears nowhere the server can read`);
ok(sync.isSealed(teacher), "the teacher's config counts as encrypted");
ok(!sync.isSealed({ url: HOST, anonKey: "a", roomId: ROOM, pin: "1" }), "a config from before does not");

section("Each link opens only its own copy");
ok(!!para?.roomKey && !!para?.viewKey, "the para link carries the room and view keys");
ok(!!board?.viewKey && !board?.roomKey, "the board link carries the view key only");
const asPara = await sync.fetchRoomState(para);
ok(asPara?.students[0].goals.length === 1 && asPara.pin === "4217", "a para sees the goals and the PIN gate");
const asBoard = await sync.fetchRoomState(board);
ok(asBoard?.students[0].name === "Zebulon", "the board sees first names");
ok(asBoard?.schedule?.blocks.length === 1, "and today's schedule");
ok(
  asBoard?.students[0].goals.length === 0 && asBoard.pin === "" && !asBoard.paraPins && asBoard.paras.length === 0,
  "but no goals, no PINs and no para names",
);
const viewBlob = [...db.raw.values()].find((r) => openWith(TEST_KEYS.viewKey, r.data))?.data;
ok(!!viewBlob && openWith(TEST_KEYS.roomKey, viewBlob) === null, "the wall copy does not open with the room key either");
const roomBlob = db.raw.get(ROOM).data;
ok(openWith(TEST_KEYS.viewKey, roomBlob) === null, "and the full room does not open with the view key");

section("An old link opens nothing");
const oldLink = btoa(JSON.stringify({ u: HOST, k: "anon", r: ROOM }));
ok(sync.decodeParaConfig(oldLink) === null, "a link with no key is refused");
ok(sync.usableParaConfig({ url: HOST, anonKey: "a", roomId: ROOM }) === null, "and so is one saved on a phone before");
ok(sync.usableParaConfig(board) === null, "a board link cannot be used as a para link");

section("Only the teacher can change the room");
const intruder = { ...teacher, ownerKey: "not-the-teacher" };
let refused = false;
try {
  await sync.pushRoomState(intruder, { ...room, pin: "0000" });
} catch {
  refused = true;
}
ok(refused, "a push without the teacher's owner key is refused");
ok((await sync.fetchRoomState(para))?.pin === "4217", "and the room is unchanged");
await sync.deleteRoom(intruder, ROOM).catch(() => {});
ok(db.raw.has(ROOM), "nor can it be deleted");

section("Scores are sealed one by one");
await sync.insertEntries(para, [
  { room_id: ROOM, student_id: "s1", goal_id: "g1", date: "2026-10-13", value: 67, para_name: "Dana", note: "refused twice" },
]);
const rawE = JSON.stringify(db.rawEntries);
// Short ids could turn up by chance inside random ciphertext, so the
// test is the row's shape: the server holds a date, a time, and a blob.
ok(
  db.rawEntries.every((e) => Object.keys(e).sort().join() === "created_at,data,date,id,room_id"),
  "the server holds only the room, the date, the time and a sealed blob",
);
ok(/^r\|[A-Za-z0-9+/=]+$/.test(db.rawEntries[0].data), "and the blob is base64, tagged with the key that opens it");
for (const word of ["Dana", "refused"])
  ok(!rawE.includes(word), `"${word}" is not readable on the server`);
ok(rawE.includes("2026-10-13"), "only the date is, so a day can still be asked for");
const pulled = await sync.fetchEntriesSince(teacher, "");
ok(pulled.length === 1 && pulled[0].value === 67 && pulled[0].note === "refused twice", "the teacher's pull opens them");
const day = await sync.fetchEntriesForDate(para, "2026-10-13");
ok(day.length === 1, "a para's page reads the day");
const boardTry = await sync.fetchEntriesForDate(board, "2026-10-13");
ok(boardTry.length === 0, "a board link reads no scores at all");

section("A rubric link answers its own round and nothing else");
const roundKey = TEST_KEYS.viewKey.split("").reverse().join("");
const rubricCfg = sync.decodeRubricConfig(
  sync.encodeRubricLink(teacher, "R1", roundKey, "https://app/").split("c=")[1],
);
ok(!!rubricCfg && rubricCfg.roundKey === roundKey, "the rubric link carries the round's key");
const rubricLink = sync.encodeRubricLink(teacher, "R1", roundKey, "https://app/");
ok(!rubricLink.includes(TEST_KEYS.roomKey) && !atob(rubricLink.split("c=")[1]).includes(TEST_KEYS.viewKey),
  "and neither the room key nor the view key");
await sync.pushRubricRound(teacher, { kind: "rubric", id: "R1", name: "Fall", due: "2026-12-01", raters: ["Ms. K"], items: [], updatedAt: "" }, roundKey);
ok((await sync.fetchRubricRound(rubricCfg))?.name === "Fall", "it opens its round");
await sync.submitRubric(rubricCfg, { roundId: "R1", studentId: "s1", goalId: "g1", rater: "Ms. K", scores: { c1: 3 }, date: "2026-10-13" });
const withoutRound = await sync.fetchEntriesSince(teacher, pulled[0].created_at);
ok(withoutRound.length === 0, "the teacher needs the round's key to read the answers");
const withRound = await sync.fetchEntriesSince({ ...teacher, roundKeys: { R1: roundKey } }, pulled[0].created_at);
ok(withRound.length === 1 && withRound[0].goal_id === "rubric:R1:g1:c1", "and with it, reads them");
// A rubric link trying to slip in an ordinary score is dropped.
db.rawEntries.push({
  id: 999, room_id: ROOM, date: "2026-10-13", created_at: new Date(Date.now() + 9e6).toISOString(),
  data: `q:R1|${sealWith(roundKey, JSON.stringify({ student_id: "s1", goal_id: "g1", value: 100, para_name: "x" }))}`,
});
const forged = await sync.fetchEntriesSince({ ...teacher, roundKeys: { R1: roundKey } }, withRound[0].created_at);
ok(forged.length === 0, "a round-sealed entry for a real goal is not accepted as a score");
ok((await sync.fetchEntriesForDate(para, "2026-10-13")).every((e) => !e.goal_id.startsWith("rubric:")),
  "and a para phone never opens rubric answers");

section("The backup is sealed with a key no link carries");
await sync.pushTeacherBackup(teacher, { state: { students: [{ fullName: "Zebulon Quartermain" }] } });
const bk = db.raw.get(TEST_KEYS.backupId);
ok(!!bk && !bk.data.includes("Quartermain"), "the backup row is ciphertext");
ok(openWith(TEST_KEYS.roomKey, bk.data) === null && openWith(TEST_KEYS.viewKey, bk.data) === null,
  "neither link key opens it");
const linkText = [sync.encodeParaLink, sync.encodeBoardLink, sync.encodeClassLink, sync.encodeClassViewLink]
  .map((f) => atob(f(teacher, "https://app/").split("c=")[1])).join(" ");
ok(!linkText.includes(TEST_KEYS.backupKey) && !linkText.includes(TEST_KEYS.ownerKey) && !linkText.includes(TEST_KEYS.backupId),
  "no link carries the backup key, its id, or the owner key");
ok((await sync.fetchTeacherBackup(teacher))?.payload?.state?.students?.[0]?.fullName === "Zebulon Quartermain",
  "the teacher's laptop opens it");

section("A saved file keeps no keys");
const file = snapshotForExport(JSON.stringify({ version: 24, state: { syncConfig: teacher, students: [] } }));
const cfgOut = file.state.syncConfig;
ok(cfgOut.url === HOST && cfgOut.backupId === TEST_KEYS.backupId, "the file still says where the room is");
ok(!cfgOut.roomKey && !cfgOut.viewKey && !cfgOut.ownerKey && !cfgOut.backupKey, "but none of the keys go with it");

section("The off switch stops every request");
let fetched = 0;
const realFetch = globalThis.fetch;
globalThis.fetch = (...a) => { fetched++; return realFetch(...a); };
sync.setSyncPaused(true);
const attempts = [
  () => sync.pushRoomState(teacher, room),
  () => sync.fetchEntriesSince(teacher, ""),
  () => sync.pushTeacherBackup(teacher, {}),
  () => sync.insertEntries(para, [{ room_id: ROOM, student_id: "s1", goal_id: "g1", date: "2026-10-13", value: 1, para_name: "x" }]),
];
let refusedAll = true;
for (const f of attempts) {
  try { await f(); refusedAll = false; } catch { /* refused, as it should be */ }
}
ok(refusedAll, "pushes, pulls, backups and scores are all refused while it is off");
ok(fetched === 0, "and not one request was made");
sync.setSyncPaused(false);
ok((await sync.fetchEntriesSince(teacher, "")).length > 0 && fetched > 0, "turned back on, requests go through again");

done();
