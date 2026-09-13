import { load, ok, section, done } from "./harness.mjs";

const { slotSpan, roomToSchedule, roomStaff, roomStudents } =
  await load("src/lib/classData.ts");
const { rotationAt, slotAt, slotRange, clockOf } =
  await load("src/lib/rotations.ts");

/**
 * The classroom screens on a link read a room, not a store, so the
 * schedule has to survive a round trip: painted slots are merged into
 * labelled blocks for the para page, and these unroll them back. What
 * matters is that the groups a linked screen shows are the groups the
 * teacher's own screen shows.
 */

section("Reading a merged block's time back");
ok(JSON.stringify(slotSpan("8:40–9:00")) === "[0,1]", "the first block is slot 0");
ok(JSON.stringify(slotSpan("9:00–9:15")) === "[1,2]", "a plain 15-minute slot");
ok(JSON.stringify(slotSpan("9:15–10:00")) === "[2,5]", "a run of three slots");
ok(JSON.stringify(slotSpan("8:40-9:00")) === "[0,1]", "a hyphen works as well as an en dash");
ok(slotSpan("12:30–1:00")?.[0] === slotSpan("12:30-1:00")?.[0], "afternoon times read the same either way");
ok(slotSpan("1:00–1:30") !== null, "an afternoon block resolves (1pm, not 1am)");
ok(slotSpan("nonsense") === null, "rubbish is refused rather than guessed at");
ok(slotSpan("9:07–9:22") === null, "a time that is not a slot boundary is refused");

section("Unrolling blocks into a day");
const blocks = [
  { time: "9:15–10:00", student: "Ana", activity: "Math", staff: "Carol", service: "INT-R" },
  { time: "9:15–10:00", student: "Ben", activity: "Math", staff: "Carol", service: "INT-R" },
  { time: "9:15–10:00", student: "Cy", activity: "Reading", staff: "Dee", service: "INT-R" },
  { time: "9:15–9:30", student: "Di", activity: "Speech", staff: undefined, service: "Speech/Language" },
];
const ids = new Map([["Ana", "a"], ["Ben", "b"], ["Cy", "c"], ["Di", "d"]]);
const sched = roomToSchedule(blocks, ids, "mon");
ok(Object.keys(sched.mon).length === 4, "every named child got a row");
ok(sched.mon.a[2]?.activity === "Math", "the block's first slot is painted");
ok(sched.mon.a[4]?.activity === "Math", "and its last");
ok(sched.mon.a[5] === null, "but not the one after it");
ok(sched.mon.a[1] === null, "nor the one before");

section("A child the room doesn't name is skipped, not invented");
const orphan = roomToSchedule(
  [{ time: "9:15–9:30", student: "Nobody", activity: "Math" }],
  ids,
  "mon",
);
ok(Object.keys(orphan.mon).length === 0, "an unknown name adds no row");

section("The groups match what the teacher's own screen would show");
const students = [
  { id: "a", name: "Ana" }, { id: "b", name: "Ben" },
  { id: "c", name: "Cy" }, { id: "d", name: "Di" },
];
const staff = [
  { id: "Carol", name: "Carol", color: "#bfdbfe" },
  { id: "Dee", name: "Dee", color: "#bbf7d0" },
];
const view = rotationAt({ students, staff, schedule: sched, absentIds: [] }, "mon", 2);
ok(view.here.length === 2, `two groups are in the room (${view.here.length})`);
ok(view.here[0].members.length === 2, "the bigger group comes first");
ok(view.here[0].activity === "Math", "and it is the Math group");
ok(view.here[0].staff?.color === "#bfdbfe", "the card takes the covering adult's own colour");
ok(view.here[0].to === 5, "the countdown runs to the end of the block, not the slot");
ok(clockOf(slotRange(view.here[0].to - 1)[1]) === "10:00", "which is 10:00");
ok(view.away.length === 1 && view.away[0].activity === "Speech", "the speech pull-out is out of the room");

section("Absence takes a child out of their group");
const withAbsent = rotationAt(
  { students, staff, schedule: sched, absentIds: ["b"] },
  "mon",
  2,
);
ok(withAbsent.here[0].members.length === 1, "the group is one smaller");
ok(withAbsent.absent.map((m) => m.name).join() === "Ben", "and they are listed absent");

section("Staff and roster come across whole");
const room = {
  students: [{ id: "a", name: "Ana", goals: [] }],
  schedule: { date: "2026-09-14", blocks: [], staffColors: { Carol: "#bfdbfe" } },
};
ok(roomStudents(room)[0].id === "a", "the roster keeps its ids, so photos and taps line up");
ok(roomStaff(room)[0].color === "#bfdbfe", "and staff keep their colour");
ok(roomStaff({ students: [] }).length === 0, "a room pushed before colours existed is empty, not broken");

section("The school day's edges");
ok(slotAt(new Date("2026-09-14T08:00:00")) === -1, "before 8:40 is outside the day");
ok(slotAt(new Date("2026-09-14T08:45:00")) === 0, "8:45 is the first slot");
ok(slotAt(new Date("2026-09-14T16:00:00")) === -1, "after 3:45 is outside it again");

done();
