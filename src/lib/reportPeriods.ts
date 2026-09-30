import type { SchoolCalendar } from "../types";
import { quartersOf } from "../components/ParentReport";

/**
 * The windows a report can be scoped to.
 *
 * Built from the calendar the teacher already keeps, so the list says
 * "Quarter 2" and means the dates they entered. Semesters are the one
 * thing the calendar has no idea of — they are derived by splitting the
 * quarter ends down the middle, which is why they only appear once
 * quarter ends exist.
 */
export interface ReportPeriod {
  id: string;
  label: string;
  /** Inclusive ISO dates. */
  start: string;
  end: string;
}

const DAY = 86_400_000;

function shift(iso: string, days: number): string {
  return new Date(Date.parse(`${iso}T12:00:00`) + days * DAY)
    .toISOString()
    .slice(0, 10);
}

/**
 * Every period worth offering, newest-useful first.
 *
 * A rolling window is included deliberately: "have I touched this in
 * the last month" is the question that does not reset to zero on the
 * first morning of a quarter, which is exactly when a quarter-scoped
 * report is least useful.
 */
export function reportPeriods(
  calendar: SchoolCalendar,
  today: string,
): ReportPeriod[] {
  const out: ReportPeriod[] = [];
  const quarters = quartersOf(
    calendar.termStart,
    calendar.termEnd,
    calendar.quarterEnds,
  );

  for (const [i, q] of quarters.entries())
    out.push({ id: `q${i}`, label: q.label, start: q.start, end: q.end });

  // Semesters: the first half of the quarters against the second. With
  // an odd number the extra quarter goes to the first half, because a
  // three-quarter year is nearly always 2 + 1.
  if (quarters.length >= 2) {
    const half = Math.ceil(quarters.length / 2);
    const halves = [quarters.slice(0, half), quarters.slice(half)];
    halves.forEach((qs, i) => {
      if (qs.length === 0) return;
      out.push({
        id: `sem${i}`,
        label: `Semester ${i + 1}`,
        start: qs[0].start,
        end: qs[qs.length - 1].end,
      });
    });
  }

  out.push({
    id: "year",
    label: "This school year",
    start: calendar.termStart,
    end: calendar.termEnd,
  });

  if (calendar.esyStart && calendar.esyEnd)
    out.push({
      id: "esy",
      label: "ESY",
      start: calendar.esyStart,
      end: calendar.esyEnd,
    });

  out.push({ id: "d30", label: "Last 30 days", start: shift(today, -29), end: today });
  out.push({ id: "d60", label: "Last 60 days", start: shift(today, -59), end: today });

  return out;
}

/** The one to open on: the period containing today, else the year. */
export function defaultPeriod(periods: ReportPeriod[], today: string): string {
  const q = periods.find(
    (p) => p.id.startsWith("q") && today >= p.start && today <= p.end,
  );
  return q?.id ?? periods.find((p) => p.id === "year")?.id ?? periods[0]?.id ?? "";
}
