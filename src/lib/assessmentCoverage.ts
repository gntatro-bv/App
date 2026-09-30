import type { GoalDef, Student } from "../types";

/**
 * How often each goal has actually been assessed, over a chosen window.
 *
 * Counting is the easy half. The useful half is **frequency**, and that
 * only means something against a span of time — so every rate here is
 * scores per week over the WINDOW, not over whatever range the data
 * happens to occupy. "Three scores" is good in a fortnight and poor in
 * a quarter, and only the window knows which this is.
 *
 * Two consequences worth keeping straight:
 *
 * - A window that has not finished is measured to TODAY, not to its own
 *   end date. Dividing this quarter's scores by the whole quarter would
 *   report a rate diluted by weeks that have not happened yet, and it
 *   would climb on its own as the term went on.
 * - A goal with nothing in the window has a rate of ZERO, not "no rate".
 *   Outside a window a single score genuinely cannot say how often; with
 *   a fixed denominator, none-in-six-weeks is a number, and it is the
 *   number the report exists to show.
 *
 * Scores live at `student.data[goalId][dateISO]`, one per goal per day,
 * so a count of dates IS the number of assessments.
 */

export interface Window {
  start: string;
  end: string;
}

export interface GoalCoverage {
  studentId: string;
  studentName: string;
  goal: GoalDef;
  /** Distinct dates with a score, inside the window. */
  times: number;
  first: string | null;
  last: string | null;
  /** Days of the window that have actually happened. */
  spanDays: number;
  /** Scores per week across that span. Zero is a real answer here. */
  perWeek: number | null;
  /** Days from the last score in the window to the window's effective
   *  end, or null if there were none. */
  daysSince: number | null;
  /**
   * The longest run of days between consecutive scores, counting the
   * last score BEFORE the window as the starting point. A goal last
   * touched three days before the quarter began and next touched a
   * fortnight in went seventeen days untouched; the calendar boundary
   * did not make that gap shorter.
   */
  longestGap: number | null;
  /** True when the goal has scores, but all of them are outside the
   *  window — "not this quarter", which is not the same as "never". */
  onlyOutside: boolean;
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
  window: Window,
): GoalCoverage {
  const all = Object.keys(student.data?.[goal.id] ?? {}).sort();
  const dates = all.filter((d) => d >= window.start && d <= window.end);
  // A window still running is measured to today; a finished one to its
  // own end. Either way the denominator is time that really elapsed.
  const until = window.end < today ? window.end : today;
  const spanDays = Math.max(1, daysBetween(window.start, until) + 1);

  const first = dates[0] ?? null;
  const last = dates[dates.length - 1] ?? null;

  // The last score before the window opened, so a gap that straddles
  // the boundary is measured whole.
  const before = all.filter((d) => d < window.start).pop() ?? null;
  const marks = before ? [before, ...dates] : dates;
  let longestGap: number | null = null;
  for (let i = 1; i < marks.length; i++) {
    const gap = daysBetween(marks[i - 1], marks[i]);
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
    perWeek: (dates.length / spanDays) * 7,
    daysSince: last ? daysBetween(last, until) : null,
    longestGap,
    onlyOutside: dates.length === 0 && all.length > 0,
    paused: !!goal.pausedUntil && goal.pausedUntil > today,
  };
}

export function coverageFor(
  students: Student[],
  studentIds: string[],
  today: string,
  window: Window,
): GoalCoverage[] {
  const wanted = new Set(studentIds);
  return students
    .filter((s) => wanted.has(s.id))
    .flatMap((s) => s.goals.map((g) => goalCoverage(s, g, today, window)));
}

/** Everything a header line wants to say about a set of goals. */
export function coverageSummary(rows: GoalCoverage[]) {
  const assessed = rows.filter((r) => r.times > 0);
  return {
    goals: rows.length,
    scores: rows.reduce((n, r) => n + r.times, 0),
    // Goals with nothing in the window are the point of the report, so
    // they are counted separately rather than dragging an average down.
    never: rows.length - assessed.length,
    /** Of those, the ones that DO have data, just not in this window. */
    neverHere: rows.filter((r) => r.onlyOutside).length,
    stale: assessed.filter((r) => (r.daysSince ?? 0) > 14).length,
    // The average is over goals that were touched at all: a page full
    // of untouched goals should not be reported as "0.4 a week", it
    // should be reported as untouched, which the count above does.
    perWeek: assessed.length
      ? assessed.reduce((n, r) => n + (r.perWeek ?? 0), 0) / assessed.length
      : null,
  };
}
