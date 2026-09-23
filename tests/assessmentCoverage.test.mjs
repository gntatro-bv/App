import { load, ok, section, done } from "./harness.mjs";

const { goalCoverage, coverageFor, coverageSummary } =
  await load("src/lib/assessmentCoverage.ts");

const goal = (id, extra = {}) => ({ id, label: id, type: "percent", max: 100, ...extra });
const kid = (id, name, data) => ({
  id, name, fullName: name, goals: Object.keys(data).map((g) => goal(g)),
  data, targets: {},
});
const TODAY = "2026-09-23";

section("Counting");
{
  const s = kid("a", "Ana", { g1: { "2026-09-01": 80, "2026-09-08": 90, "2026-09-15": 70 } });
  const c = goalCoverage(s, goal("g1"), TODAY);
  ok(c.times === 3, "three dates, three assessments");
  ok(c.first === "2026-09-01" && c.last === "2026-09-15", "first and last are found");
  ok(c.daysSince === 8, `and how long since (${c.daysSince} days)`);
}
{
  const s = kid("a", "Ana", { g1: {} });
  const c = goalCoverage(s, goal("g1"), TODAY);
  ok(c.times === 0, "a goal with no scores counts zero");
  ok(c.perWeek === null && c.daysSince === null,
     "and has no rate and no staleness rather than a misleading zero");
}

section("Frequency is per week over the goal's own span");
{
  // 23 days, 4 scores → 4/23*7 ≈ 1.2 a week.
  const s = kid("a", "Ana", {
    g1: { "2026-09-01": 1, "2026-09-08": 1, "2026-09-15": 1, "2026-09-22": 1 },
  });
  const c = goalCoverage(s, goal("g1"), TODAY);
  ok(Math.abs(c.perWeek - 1.2) < 0.1, `about once a week (${c.perWeek?.toFixed(2)})`);
  ok(c.spanDays === 23, `across the span it has actually existed (${c.spanDays} days)`);
}
{
  const s = kid("a", "Ana", { g1: { "2026-09-22": 1 } });
  const c = goalCoverage(s, goal("g1"), TODAY);
  ok(c.times === 1, "one score is one score");
  ok(c.perWeek === null,
     "but not a rate — one point cannot say how often, and 7/week would be a lie");
}
{
  // A goal written last week, scored daily, must not look sparse next to
  // one written in September.
  const fresh = kid("a", "Ana", {
    g1: { "2026-09-21": 1, "2026-09-22": 1, "2026-09-23": 1 },
  });
  const c = goalCoverage(fresh, goal("g1"), TODAY);
  ok(c.perWeek > 6, `a new goal scored daily reads as daily (${c.perWeek?.toFixed(1)}/wk)`);
}

section("The longest gap catches a goal that stalled");
{
  const s = kid("a", "Ana", {
    g1: { "2026-09-01": 1, "2026-09-02": 1, "2026-09-03": 1, "2026-09-23": 1 },
  });
  const c = goalCoverage(s, goal("g1"), TODAY);
  ok(c.times === 4, "four scores looks healthy");
  ok(c.longestGap === 20, `but twenty days went by untouched (${c.longestGap})`);
}
ok(goalCoverage(kid("a", "A", { g1: { "2026-09-01": 1 } }), goal("g1"), TODAY).longestGap === null,
   "one score has no gap to report");

section("Paused goals are marked, not hidden");
{
  const s = kid("a", "Ana", { g1: { "2026-09-01": 1 } });
  const c = goalCoverage(s, goal("g1", { pausedUntil: "2026-10-01" }), TODAY);
  ok(c.paused, "a goal paused into the future says so");
  const over = goalCoverage(s, goal("g1", { pausedUntil: "2026-09-01" }), TODAY);
  ok(!over.paused, "a pause that has expired does not");
}

section("Picking children");
{
  const roster = [
    kid("a", "Ana", { g1: { "2026-09-01": 1 }, g2: {} }),
    kid("b", "Ben", { g3: { "2026-09-02": 1, "2026-09-09": 1 } }),
    kid("c", "Cy", { g4: {} }),
  ];
  ok(coverageFor(roster, ["a"], TODAY).length === 2, "one child brings their goals");
  ok(coverageFor(roster, ["a", "b"], TODAY).length === 3, "two children bring theirs");
  ok(coverageFor(roster, [], TODAY).length === 0, "nobody selected, nothing reported");
  const all = coverageFor(roster, ["a", "b", "c"], TODAY);
  ok(all.length === 4, "the whole group is every goal on it");
  ok(all.every((r) => r.studentName), "each row still says whose goal it is");
}

section("The group summary");
{
  const roster = [
    kid("a", "Ana", { g1: { "2026-09-01": 1, "2026-09-08": 1 }, g2: {} }),
    kid("b", "Ben", { g3: { "2026-09-22": 1 } }),
  ];
  const sum = coverageSummary(coverageFor(roster, ["a", "b"], TODAY));
  ok(sum.goals === 3, "three goals across the group");
  ok(sum.scores === 3, "three scores between them");
  ok(sum.never === 1, "one goal has never been assessed at all");
  ok(sum.stale === 1, `and one has not been touched in a fortnight (${sum.stale})`);
  ok(sum.perWeek !== null, "with an average rate over the goals that have one");
}
ok(coverageSummary([]).perWeek === null, "an empty report averages nothing");

done();
