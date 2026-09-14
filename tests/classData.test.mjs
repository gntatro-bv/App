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
ok(view.here.length === 2, `two cards are in the room (${view.here.length})`);
ok(view.here[0].members.length === 2, "the bigger card comes first");
ok(view.here[0].parts[0].activity === "Math", "and it is the Math group");
ok(view.here[0].color === "#bfdbfe", "the card takes the covering adult's own colour");
ok(view.here[0].to === 5, "the countdown runs to the end of the block, not the slot");
ok(clockOf(slotRange(view.here[0].to - 1)[1]) === "10:00", "which is 10:00");
ok(view.away.length === 1 && view.away[0].parts[0].activity === "Speech",
   "the speech pull-out is out of the room");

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



// ---------------------------------------------------------------------
// What counts as being out of the room.
// ---------------------------------------------------------------------
const { isAway, DEFAULT_AWAY_RULES } = await load("src/lib/rotations.ts");
const c = (activity, service = "") => ({ activity, service });
const rules = (patch) => ({ ...DEFAULT_AWAY_RULES, ...patch });

section("The defaults reproduce the rule that used to be hard-coded");
ok(isAway(c("Speech pull-out", "speech")), "speech is out");
ok(isAway(c("Anything", "ot")) && isAway(c("Anything", "pt")), "so are OT and PT");
ok(isAway(c("Chess club", "extra")), "and extracurricular");
ok(!isAway(c("Math", "sped")), "INT-R is in the room");
ok(!isAway(c("ELA", "genEd")), "and so is gen ed, by default");
ok(isAway(c("Specials", "genEd")), "but Specials is out on its name");
ok(isAway(c("RR/Lunch", "genEd")), "and a name with a slash in it still matches");

section("A tag can be moved");
ok(isAway(c("ELA", "genEd"), rules({ tags: { ...DEFAULT_AWAY_RULES.tags, genEd: true } })),
   "marking Gen Ed out sends gen-ed work out");
ok(!isAway(c("Speech", "speech"), rules({ tags: { ...DEFAULT_AWAY_RULES.tags, speech: false } })),
   "and push-in speech can be kept in the room");

section('"Always in" beats "always out", and both beat the tag');
const genEdOut = { ...DEFAULT_AWAY_RULES.tags, genEd: true };
ok(!isAway(c("Morning Meeting", "genEd"),
   rules({ tags: genEdOut, inWords: ["Morning Meeting"] })),
   "Morning Meeting stays put even with Gen Ed marked out");
ok(isAway(c("Specials", "genEd"), rules({ tags: genEdOut })),
   "while Specials still goes");
ok(!isAway(c("Lunch Bunch", "sped"), rules({ inWords: ["Lunch Bunch"] })),
   "an in-word wins over an out-word inside the same name");

section("Whole words only");
ok(!isAway(c("Reading Charts", "sped")), '"Art" does not catch "Charts"');
ok(!isAway(c("Smart Start", "sped")), "nor \"Smart\"");
ok(isAway(c("Art", "sped")), "but Art itself is out");
ok(isAway(c("PE", "sped")) && isAway(c("P.E.", "sped")), "PE and P.E. are the same word");
ok(isAway(c("Music Therapy", "sped")), "a word anywhere in the name counts");

section("Nothing set means nothing is out");
const none = { tags: {}, outWords: [], inWords: [] };
ok(!isAway(c("Specials", "genEd"), none), "an emptied ruleset keeps everyone in");
ok(!isAway(c("", ""), DEFAULT_AWAY_RULES), "and a blank cell is not out on a technicality");

section("Untagged blocks fall to the names alone");
ok(isAway(c("Specials", "")), "an untagged Specials is still out");
ok(!isAway(c("Centers", "")), "an untagged Centers is not");



// ---------------------------------------------------------------------
// One adult is one card.
// ---------------------------------------------------------------------
section("An adult running two things is one card, split");
const twoJobs = roomToSchedule(
  [
    { time: "9:15–10:00", student: "Ana", activity: "Gait Trainer", staff: "Carol", service: "INT-R" },
    { time: "9:15–9:45", student: "Ben", activity: "iReady", staff: "Carol", service: "INT-R" },
    { time: "9:15–10:00", student: "Cy", activity: "Math", staff: "Dee", service: "INT-R" },
  ],
  ids,
  "mon",
);
const merged = rotationAt(
  { students, staff, schedule: twoJobs, absentIds: [] },
  "mon",
  2,
);
ok(merged.here.length === 2, `two adults, two cards (${merged.here.length})`);
const carol = merged.here.find((g) => g.staff?.name === "Carol");
ok(carol.parts.length === 2, `Carol's two jobs are one card in two parts (${carol.parts.length})`);
ok(carol.parts.map((p) => p.activity).join() === "Gait Trainer,iReady",
   "both are named, in order");
ok(carol.members.length === 2, "and both children count toward the card");
ok(carol.to === 4, "the card changes when its FIRST part ends, not its last");
ok(carol.parts.find((p) => p.activity === "Gait Trainer").to === 5,
   "while each part keeps its own end");

section("Two adults on the same activity stay two cards");
const shared = roomToSchedule(
  [
    { time: "9:15–9:45", student: "Ana", activity: "Math", staff: "Carol" },
    { time: "9:15–9:45", student: "Ben", activity: "Math", staff: "Dee" },
  ],
  ids,
  "mon",
);
const split = rotationAt({ students, staff, schedule: shared, absentIds: [] }, "mon", 2);
ok(split.here.length === 2, "a rotation is still a rotation");

section("Unstaffed activities are not swept into one card");
const nobody = roomToSchedule(
  [
    { time: "9:15–9:45", student: "Ana", activity: "Centers" },
    { time: "9:15–9:45", student: "Ben", activity: "Quiet Reading" },
  ],
  ids,
  "mon",
);
const loose = rotationAt({ students, staff, schedule: nobody, absentIds: [] }, "mon", 2);
ok(loose.here.length === 2, "two unrelated blocks with nobody on them stay apart");

section("Speech, OT and PT are the schedule's orange");
const ORANGE = "#ff9900";
for (const [key, label] of [["speech", "Speech"], ["ot", "OT"], ["pt", "PT"]]) {
  const grid = { mon: { a: Array(28).fill(null) } };
  grid.mon.a[2] = { activity: label, service: key, staffId: "Carol" };
  const v = rotationAt(
    { students, staff, schedule: grid, absentIds: [], rules: { tags: {}, outWords: [], inWords: [] } },
    "mon",
    2,
  );
  ok(v.here[0].color === ORANGE, `${label} is ${ORANGE}, not the adult's colour`);
}

section("And everything else still follows the adult");
const plain = { mon: { a: Array(28).fill(null) } };
plain.mon.a[2] = { activity: "Math", service: "sped", staffId: "Carol" };
const pv = rotationAt({ students, staff, schedule: plain, absentIds: [] }, "mon", 2);
ok(pv.here[0].color === "#bfdbfe", "an INT-R block is the covering adult's colour");
const noOne = { mon: { a: Array(28).fill(null) } };
noOne.mon.a[2] = { activity: "Centers", service: "sped" };
const nv = rotationAt({ students, staff, schedule: noOne, absentIds: [] }, "mon", 2);
ok(nv.here[0].color === "#475569", "a block with nobody on it falls back to slate");

section("A speech block never merges into an adult's other work");
const mixed = { mon: { a: Array(28).fill(null), b: Array(28).fill(null) } };
mixed.mon.a[2] = { activity: "Math", service: "sped", staffId: "Carol" };
mixed.mon.b[2] = { activity: "Speech", service: "speech", staffId: "Carol" };
const mv = rotationAt(
  { students, staff, schedule: mixed, absentIds: [], rules: { tags: {}, outWords: [], inWords: [] } },
  "mon",
  2,
);
ok(mv.here.length === 2, "so its orange survives");

done();
