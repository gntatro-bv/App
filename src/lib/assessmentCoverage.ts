import type { GoalDef, Student } from "../types";

/**
 * How often each goal has actually been assessed.
 *
 * Counting is the easy half. The useful half is **frequency**, and that
 * needs a window: "12 scores" means something quite different on a goal
 * written in September and one written last week. So every rate here is
 * per week over the goal's own span — first score to today — and a goal
 * with one score has no rate at all rather than a misleading one.
 *
 * Scores live at `student.data[goalId][dateISO]`, one per goal per day,
 * so a count of dates IS the number of assessments.
 */

export interface GoalCoverage {
  studentId: string;
  studentName: string;
  goal: GoalDef;
  /** Distinct dates with a score. */
  times: number;
  first: string | null;
  last: string | null;
  /** Days from the first score to today, inclusive. */
  spanDays: number;
  /** Scores per week across that span; null when there is nothing to
   *  average — one score is a count, not a rate. */
  perWeek: number | null;
  /** Days since the last score, or null if never assessed. */
  daysSince: number | null;
  /** The longest run of days between two consecutive scores. Surfaces a
   *  goal that looks well covered but sat untouched for a month. */
  longestGap: number | null;
  paused: boolean;
}

const DAY = 86_400_000;

function daysBetween(a: string, b: string): number {
  return Math.round(
    (Date.parse(`${b}T12:00:00`) - Date.parse(`${a}T12:00:00`)) / DAY,
  );
}

export function goalCoverage(
  student: Student,
  goal: GoalDef,
  today: string,
): GoalCoverage {
  const dates = Object.keys(student.data?.[goal.id] ?? {}).sort();
  const first = dates[0] ?? null;
  const last = dates[dates.length - 1] ?? null;
  const spanDays = first ? Math.max(1, daysBetween(first, today) + 1) : 0;
  let longestGap: number | null = null;
  for (let i = 1; i < dates.length; i++) {
    const gap = daysBetween(dates[i - 1], dates[i]);
    if (longestGap === null || gap > longestGap) longestGap = gap;
  }
  return {
    studentId: student.id,
    studentName: student.name,
    goal,
    times: dates.length,
    first,
    last,
    spanDays,
    // Two scores a week apart is one per week, not two — the span is
    // what was available, and a single score spans nothing.
    perWeek: dates.length > 1 && spanDays > 1 ? (dates.length / spanDays) * 7 : null,
    daysSince: last ? daysBetween(last, today) : null,
    longestGap,
    paused: !!goal.pausedUntil && goal.pausedUntil > today,
  };
}

export function coverageFor(
  students: Student[],
  studentIds: string[],
  today: string,
): GoalCoverage[] {
  const wanted = new Set(studentIds);
  return students
    .filter((s) => wanted.has(s.id))
    .flatMap((s) => s.goals.map((g) => goalCoverage(s, g, today)));
}

/** Everything a header line wants to say about a set of goals. */
export function coverageSummary(rows: GoalCoverage[]) {
  const assessed = rows.filter((r) => r.times > 0);
  const rated = rows.filter((r) => r.perWeek !== null);
  return {
    goals: rows.length,
    scores: rows.reduce((n, r) => n + r.times, 0),
    // Goals with nothing at all are the point of the report, so they are
    // counted separately rather than dragging an average down.
    never: rows.length - assessed.length,
    stale: assessed.filter((r) => (r.daysSince ?? 0) > 14).length,
    perWeek: rated.length
      ? rated.reduce((n, r) => n + (r.perWeek ?? 0), 0) / rated.length
      : null,
  };
}
