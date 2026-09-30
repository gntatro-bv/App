import { load, ok, section, done } from "./harness.mjs";

const { goalCoverage, coverageFor, coverageSummary } =
  await load("src/lib/assessmentCoverage.ts");
const { reportPeriods, defaultPeriod } = await load("src/lib/reportPeriods.ts");

const goal = (id, extra = {}) => ({ id, label: id, type: "percent", max: 100, ...extra });
const kid = (id, name, data) => ({
  id, name, fullName: name, goals: Object.keys(data).map((g) => goal(g)),
  data, targets: {},
});
const TODAY = "2026-09-23";
/** The window every test uses unless it is about windows. */
const SEPT = { start: "2026-09-01", end: "2026-09-30" };

section("Counting, inside a window");
{
  const s = kid("a", "Ana", { g1: { "2026-09-01": 80, "2026-09-08": 90, "2026-09-15": 70 } });
  const c = goalCoverage(s, goal("g1"), TODAY, SEPT);
  ok(c.times === 3, "three dates, three assessments");
  ok(c.first === "2026-09-01" && c.last === "2026-09-15", "first and last are found");
  ok(c.daysSince === 8, `and how long since (${c.daysSince} days)`);
}
{
  const s = kid("a", "Ana", { g1: {} });
  const c = goalCoverage(s, goal("g1"), TODAY, SEPT);
  ok(c.times === 0, "a goal with no scores counts zero");
  ok(c.perWeek === 0, "and its rate is zero — with a fixed window that is a real answer");
  ok(c.daysSince === null, "but there is no 'last', so no staleness to report");
  ok(!c.onlyOutside, "and it is genuinely never assessed, not merely not-this-period");
}

section("Scores outside the window do not count");
{
  const s = kid("a", "Ana", {
    g1: { "2026-08-10": 1, "2026-08-20": 1, "2026-09-05": 1 },
  });
  const c = goalCoverage(s, goal("g1"), TODAY, SEPT);
  ok(c.times === 1, `only September's score is counted (${c.times})`);
  ok(c.first === "2026-09-05", "and the first is the first inside the window");
}
{
  // The case the report exists for: worked on last quarter, ignored this
  // one. "Never" would be a lie; zero is the truth.
  const s = kid("a", "Ana", { g1: { "2026-08-10": 1, "2026-08-20": 1 } });
  const c = goalCoverage(s, goal("g1"), TODAY, SEPT);
  ok(c.times === 0, "nothing in the window");
  ok(c.onlyOutside, "and it is flagged as assessed, but not in this period");
  ok(c.last === null, "with no last date inside it");
}

section("The rate divides by the window, not by the data");
{
  // Sept 1 → today (Sept 23) is 23 days. 4 scores → 4/23*7 ≈ 1.2.
  const s = kid("a", "Ana", {
    g1: { "2026-09-01": 1, "2026-09-08": 1, "2026-09-15": 1, "2026-09-22": 1 },
  });
  const c = goalCoverage(s, goal("g1"), TODAY, SEPT);
  ok(c.spanDays === 23, `a window still running is measured to today (${c.spanDays} days)`);
  ok(Math.abs(c.perWeek - 1.2) < 0.1, `about once a week (${c.perWeek.toFixed(2)})`);
}
{
  // Same four scores, but the window has closed: now it is the whole of
  // September, 30 days, so the rate is lower and rightly so.
  const s = kid("a", "Ana", {
    g1: { "2026-09-01": 1, "2026-09-08": 1, "2026-09-15": 1, "2026-09-22": 1 },
  });
  const c = goalCoverage(s, goal("g1"), "2026-10-15", SEPT);
  ok(c.spanDays === 30, `a finished window is measured to its own end (${c.spanDays})`);
  ok(Math.abs(c.perWeek - 0.93) < 0.05, `and the rate is over all of it (${c.perWeek.toFixed(2)})`);
}
{
  // One score late in a long window is a bad rate, not an absent one —
  // this is the case the old span-based rate could not express.
  const s = kid("a", "Ana", { g1: { "2026-09-22": 1 } });
  const c = goalCoverage(s, goal("g1"), TODAY, SEPT);
  ok(c.times === 1, "one score is one score");
  ok(c.perWeek > 0 && c.perWeek < 0.5,
     `and reads as rare rather than as nothing (${c.perWeek.toFixed(2)}/wk)`);
}
{
  const daily = kid("a", "Ana", {
    g1: { "2026-09-21": 1, "2026-09-22": 1, "2026-09-23": 1 },
  });
  const week = { start: "2026-09-21", end: "2026-09-25" };
  const c = goalCoverage(daily, goal("g1"), TODAY, week);
  ok(c.perWeek === 7, `scored every day of a short window reads as daily (${c.perWeek})`);
}

section("The longest gap counts across the edge of the window");
{
  const s = kid("a", "Ana", {
    g1: { "2026-09-01": 1, "2026-09-02": 1, "2026-09-03": 1, "2026-09-23": 1 },
  });
  const c = goalCoverage(s, goal("g1"), TODAY, SEPT);
  ok(c.times === 4, "four scores looks healthy");
  ok(c.longestGap === 20, `but twenty days went by untouched (${c.longestGap})`);
}
{
  // Last touched three days before the window; next touched a fortnight
  // in. Seventeen days, and the calendar boundary does not shorten it.
  const s = kid("a", "Ana", { g1: { "2026-08-29": 1, "2026-09-15": 1 } });
  const c = goalCoverage(s, goal("g1"), TODAY, SEPT);
  ok(c.times === 1, "only the score inside the window is counted");
  ok(c.longestGap === 17, `but the gap is measured whole (${c.longestGap} days)`);
}
ok(
  goalCoverage(kid("a", "A", { g1: { "2026-09-01": 1 } }), goal("g1"), TODAY, SEPT)
    .longestGap === null,
  "one score and nothing before it has no gap to report",
);

section("Paused goals are marked, not hidden");
{
  const s = kid("a", "Ana", { g1: { "2026-09-01": 1 } });
  const c = goalCoverage(s, goal("g1", { pausedUntil: "2026-10-01" }), TODAY, SEPT);
  ok(c.paused, "a goal paused into the future says so");
  const over = goalCoverage(s, goal("g1", { pausedUntil: "2026-09-01" }), TODAY, SEPT);
  ok(!over.paused, "a pause that has expired does not");
}

section("Picking children");
{
  const roster = [
    kid("a", "Ana", { g1: { "2026-09-01": 1 }, g2: {} }),
    kid("b", "Ben", { g3: { "2026-09-02": 1, "2026-09-09": 1 } }),
    kid("c", "Cy", { g4: {} }),
  ];
  ok(coverageFor(roster, ["a"], TODAY, SEPT).length === 2, "one child brings their goals");
  ok(coverageFor(roster, ["a", "b"], TODAY, SEPT).length === 3, "two children bring theirs");
  ok(coverageFor(roster, [], TODAY, SEPT).length === 0, "nobody selected, nothing reported");
  const all = coverageFor(roster, ["a", "b", "c"], TODAY, SEPT);
  ok(all.length === 4, "the whole group is every goal on it");
  ok(all.every((r) => r.studentName), "each row still says whose goal it is");
}

section("The group summary");
{
  const roster = [
    kid("a", "Ana", { g1: { "2026-09-01": 1, "2026-09-08": 1 }, g2: {} }),
    kid("b", "Ben", { g3: { "2026-09-22": 1 } }),
  ];
  const sum = coverageSummary(coverageFor(roster, ["a", "b"], TODAY, SEPT));
  ok(sum.goals === 3, "three goals across the group");
  ok(sum.scores === 3, "three scores between them");
  ok(sum.never === 1, "one goal has nothing in the window");
  ok(sum.neverHere === 0, "and it has nothing outside it either — genuinely never");
  ok(sum.stale === 1, `and one has not been touched in a fortnight (${sum.stale})`);
  ok(sum.perWeek !== null, "with an average rate over the goals that were touched");
}
{
  const roster = [kid("a", "Ana", { g1: { "2026-08-01": 1 } })];
  const sum = coverageSummary(coverageFor(roster, ["a"], TODAY, SEPT));
  ok(sum.never === 1 && sum.neverHere === 1,
     "a goal worked on before the window is counted apart from one never touched");
}

section("The periods offered come from the calendar");
const cal = {
  termStart: "2026-08-17",
  termEnd: "2027-05-28",
  schoolDays: ["mon", "tue", "wed", "thu", "fri"],
  noSchoolDays: {},
  rotationLabels: [],
  quarterEnds: ["2026-10-16", "2026-12-18", "2027-03-12", "2027-05-28"],
};
{
  const ps = reportPeriods(cal, TODAY);
  const labels = ps.map((p) => p.label);
  ok(labels.filter((l) => /^Quarter/.test(l)).length === 4, `four quarters (${labels.filter((l) => /^Quarter/.test(l)).length})`);
  ok(labels.includes("Semester 1") && labels.includes("Semester 2"),
     "two semesters, split down the middle of the quarters");
  const sem1 = ps.find((p) => p.label === "Semester 1");
  ok(sem1.start === "2026-08-17" && sem1.end === "2026-12-18",
     `the first half runs from the term start to the end of Q2 (${sem1.start}–${sem1.end})`);
  ok(labels.includes("This school year"), "the whole year");
  ok(labels.includes("Last 30 days") && labels.includes("Last 60 days"),
     "and rolling windows that do not reset on the first day of a quarter");
  const d30 = ps.find((p) => p.id === "d30");
  ok(d30.start === "2026-08-25" && d30.end === TODAY,
     `thirty days ending today (${d30.start}–${d30.end})`);
}
{
  const ps = reportPeriods(cal, TODAY);
  const id = defaultPeriod(ps, TODAY);
  const p = ps.find((x) => x.id === id);
  ok(TODAY >= p.start && TODAY <= p.end, `it opens on the period containing today (${p.label})`);
  ok(p.label === "Quarter 1", "which in September is the first quarter");
}
{
  // No quarter ends set: no semesters to derive, and the year still works.
  const bare = { ...cal, quarterEnds: [] };
  const ps = reportPeriods(bare, TODAY);
  ok(!ps.some((p) => /Semester/.test(p.label)),
     "semesters need quarter ends, and say nothing rather than guessing");
  ok(ps.some((p) => p.id === "year"), "the school year is always offered");
  ok(defaultPeriod(ps, TODAY) !== "", "and there is always something to open on");
}
{
  const withEsy = { ...cal, esyStart: "2027-06-08", esyEnd: "2027-07-17" };
  ok(reportPeriods(withEsy, TODAY).some((p) => p.label === "ESY"),
     "ESY appears once its dates are set");
}

done();
