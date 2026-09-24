import { load, ok, section, done } from "./harness.mjs";

const R = await load("src/lib/rubrics.ts");

const cat = (id, label = id) => ({ id, label });
const def = (levels, cats) => ({ levels, categories: cats });
const ans = (rater, categoryId, value, at, extra = {}) => ({
  roundId: "r1",
  studentId: "s1",
  goalId: "g1",
  categoryId,
  rater,
  value,
  at,
  ...extra,
});
const round = (over = {}) => ({
  id: "r1",
  name: "Fall",
  opened: "2026-09-01",
  due: "2026-09-30",
  raters: ["Ada", "Bo", "Cy"],
  items: [{ studentId: "s1", goalId: "g1" }],
  ...over,
});
const item = { studentId: "s1", goalId: "g1" };

section("the due date closes a round, and only a reopen opens it");
ok(R.roundOpen(round(), "2026-09-15"), "open before the due date");
ok(R.roundOpen(round(), "2026-09-30"), "open ON the due date — inclusive");
ok(!R.roundOpen(round(), "2026-10-01"), "shut the day after");
ok(
  R.roundState(round(), "2026-10-01") === "past-due",
  "a round past its date reads as past-due, not as one the teacher closed",
);
ok(R.roundState(round(), "2026-09-30") === "due-today", "due today is its own state");
ok(
  !R.roundOpen(round({ closedAt: "2026-09-10T10:00:00Z" }), "2026-09-11"),
  "closing early beats the date",
);
ok(
  R.roundOpen({ ...round(), closedAt: undefined, due: "2026-10-20" }, "2026-10-01"),
  "reopening with a later date lets answers back in",
);

section("collected-on dates the answers");
ok(R.collectedOn(round()) === "2026-09-30", "a round that ran out is dated its due date");
ok(
  R.collectedOn(round({ closedAt: "2026-09-12T15:00:00Z" })) === "2026-09-12",
  "a round shut early is dated the day it was shut",
);

section("who is asked");
ok(
  R.ratersFor(round(), item).length === 3,
  "an item with no list of its own asks everyone on the round",
);
ok(
  R.ratersFor(round(), { ...item, raters: ["Bo"] }).join() === "Bo",
  "an item can narrow it — the PE teacher is not asked about everybody",
);
ok(
  R.ratersFor(round(), { ...item, raters: ["Zed"] }).length === 3,
  "a name no longer on the round falls back to everyone rather than asking nobody",
);
ok(
  R.itemsForRater(round({ items: [item, { studentId: "s2", goalId: "g2", raters: ["Bo"] }] }), "Ada")
    .length === 1,
  "a rater sees only the children they were assigned",
);

section("newest answer wins");
const changed = [
  ans("Ada", "c1", 2, "2026-09-05T10:00:00Z"),
  ans("Ada", "c1", 4, "2026-09-06T10:00:00Z"),
];
ok(R.latest(changed).length === 1, "one answer survives per rater and category");
ok(R.latest(changed)[0].value === 4, "and it is the newer one");

section("the averages");
const d = def(["1", "2", "3", "4"], [cat("c1"), cat("c2")]);
const rows = [
  ans("Ada", "c1", 4, "2026-09-05T10:00:00Z"),
  ans("Ada", "c2", 2, "2026-09-05T10:01:00Z"),
  ans("Bo", "c1", 2, "2026-09-06T10:00:00Z"),
  ans("Bo", "c2", 2, "2026-09-06T10:01:00Z"),
];
const res = R.scoreRound(round(), item, d, rows);
ok(res.byCategory.c1.avg === 3, "a category averages its raters");
ok(res.byCategory.c1.split === true, "4 against 2 is flagged as a disagreement");
ok(res.byCategory.c2.split === false, "2 and 2 is not");
ok(res.overall === 2.5, "overall is the mean of the category averages");
ok(res.answered.length === 2 && res.missing.join() === "Cy", "Cy is named as still to answer");
ok(res.byRater.Ada === 3, "each rater's own mean is kept");
ok(res.rawByRater.Ada.c1 === 4, "and the level they actually gave, for the table");

section("a category nobody answered is absent, not zero");
const partial = R.scoreRound(round(), item, d, [ans("Ada", "c1", 4, "2026-09-05T10:00:00Z")]);
ok(!("c2" in partial.byCategory), "the unanswered category has no row");
ok(partial.overall === 4, "and does not drag the average toward nothing");

section("the mean is of categories, not of every tap");
// c1 answered by three, c2 by one. Averaging all six taps would let the
// busy category outvote the other.
const lopsided = R.scoreRound(round(), item, d, [
  ans("Ada", "c1", 4, "2026-09-05T10:00:00Z"),
  ans("Bo", "c1", 4, "2026-09-05T10:00:00Z"),
  ans("Cy", "c1", 4, "2026-09-05T10:00:00Z"),
  ans("Ada", "c2", 1, "2026-09-05T10:00:00Z"),
]);
ok(lopsided.overall === 2.5, "each category weighs the same (2.5, not 3.25)");

section("percent is of the rubric's own scale");
ok(R.pctOfScale(1, 4) === 0, "the bottom level is 0%");
ok(R.pctOfScale(4, 4) === 100, "the top level is 100%");
ok(
  R.pctOfScale(2.5, 4) === 50 && R.pctOfScale(3.5, 6) === 50,
  "halfway is 50 on both a 4-point and a 6-point rubric — the two compare",
);
ok(R.pctOfScale(2, 4) === 33.3, "and a level is worth more on a short scale");

section("what reaches the goal's graph");
const student = { id: "s1", name: "Kid", goals: [] };
const goal = { id: "g1", label: "G", type: "percent", max: 100, rubric: d };
const later = round({ due: "2026-12-31" });
ok(
  R.rubricPoints([later], rows, student, goal, "2026-10-01").length === 0,
  "an OPEN round contributes nothing — a half-collected opinion is not a data point",
);
ok(
  R.rubricPoints([later], rows, student, goal, "2027-01-02").length === 1,
  "the same round contributes the moment its date passes, with nobody pressing anything",
);
ok(
  R.rubricPoints(
    [round({ closedAt: "2026-09-12T15:00:00Z" })],
    rows, student, goal, "2026-09-13",
  ).length === 1,
  "so does one the teacher shut early",
);
const pt = R.rubricPoints([round()], rows, student, goal, "2026-10-05")[0];
ok(pt.value === 50, "2.5 of 4 lands at 50 on a goal out of 100");
ok(pt.avg === 2.5 && pt.levels === 4, "the honest numbers travel with it for the tooltip");
ok(pt.date === "2026-09-30", "dated when the answers were collected");
ok(
  R.rubricPoints([round()], rows, student, { ...goal, rubric: undefined }, "2026-10-05")
    .length === 0,
  "a goal with no rubric has no points",
);
ok(
  R.rubricPoints([round()], rows, student, { ...goal, max: 20 }, "2026-10-05")[0]
    .value === 10,
  "and it is put on the goal's own scale, not pasted on as a percent",
);

section("how an answer travels");
const gid = R.rubricGoalId("round1", "goal1", "cat1");
ok(gid === "rubric:round1:goal1:cat1", "namespaced like the routine check-offs");
const parsed = R.parseRubricGoalId(gid);
ok(
  parsed.roundId === "round1" && parsed.goalId === "goal1" && parsed.categoryId === "cat1",
  "and it parses back",
);
ok(R.parseRubricGoalId("pt:item9") === null, "a routine check-off is not mistaken for one");
ok(R.parseRubricGoalId("abc123") === null, "nor is an ordinary goal id");

section("the scale can be resized without losing the words");
const three = R.setLevelCount(def(["a", "b", "c", "d"], []), 3);
ok(three.join() === "a,b,c", "trimming keeps the labels that survive");
const six = R.setLevelCount(def(["a", "b", "c"], []), 6);
ok(six.length === 6 && six[5] === "Level 6", "growing names the new columns rather than leaving blanks");
ok(R.setLevelCount(def(["a", "b", "c"], []), 99).length === 6, "6 is the ceiling");
ok(R.setLevelCount(def(["a", "b", "c"], []), 1).length === 3, "3 is the floor");

section("a rubric can have every box written out");
const efCat = {
  id: "c1",
  label: "Getting started",
  cells: ["Needs an adult", "After a prompt", "After a glance", "On their own"],
};
const ef = { style: "cells", levels: ["1", "2", "3", "4"], categories: [efCat] };
ok(R.cellText(ef, efCat, 0) === "Needs an adult", "a rater reads the category's own words");
ok(
  R.cellText(ef, { ...efCat, cells: ["", "", "", ""] }, 2) === "3",
  "a box left empty falls back to the column heading rather than a blank button",
);
ok(
  R.cellText({ ...ef, style: "shared" }, efCat, 0) === "1",
  "the shared shape ignores cells even when they are there — switching back changes nothing but the display",
);

section("resizing takes the cells with it");
const grown = R.resizeLevels(ef, 6);
ok(grown.levels.length === 6, "the scale grows");
ok(
  grown.categories[0].cells.length === 6,
  "and every category's words grow with it, so nothing ends up under the wrong column",
);
ok(
  grown.categories[0].cells[3] === "On their own" && grown.categories[0].cells[4] === "",
  "what was written stays where it was; the new boxes are empty",
);
const shrunk = R.resizeLevels(grown, 3);
ok(shrunk.categories[0].cells.length === 3, "trimming trims the words too");
ok(
  R.resizeLevels({ levels: ["a", "b", "c"], categories: [{ id: "x", label: "X" }] }, 5)
    .categories[0].cells === undefined,
  "a shared-words rubric grows no cells it was not using",
);

section("the shape is part of what was sent");
const r1 = round();
ok(
  R.roundMark(r1, "A") !== R.roundMark(r1, "B"),
  "rewriting the rubric changes the mark, so the card can say the link is out of date",
);
ok(R.roundMark(r1, "A") === R.roundMark(r1, "A"), "and an unchanged one does not");

done();
