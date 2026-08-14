import type { ScheduleCell, SpecialsGrid } from "../types";

/**
 * Specials rotate on an A/B/C/D cycle, and which special a child has
 * depends on the day AND the child — Aarush can be at PE while Maggie is
 * at Music. The schedule stores the generic block ("Specials"); this
 * turns it into what the child actually has once the day is known.
 */

/** "RR/Specials" is still a Specials block — the RR is a restroom run. */
const base = (a: string) => a.replace(/^RR\s*\/\s*/i, "").trim();

export function isSpecialsBlock(cell: ScheduleCell | null | undefined): boolean {
  return !!cell && !cell.absent && /^specials$/i.test(base(cell.activity));
}

/** Marker stored against a date meaning "no specials at all today". */
export const NO_SPECIALS = "";

/** The ordered specials a child has on a rotation day. */
export function entriesFor(
  grid: SpecialsGrid,
  day: string,
  studentId: string,
): string[] {
  if (!day) return [];
  return (grid.cells[day]?.[studentId] ?? []).filter((s) => s.trim());
}

/** Consecutive runs of Specials slots, as [firstSlot, ...] groups. */
function specialsRuns(slots: (ScheduleCell | null)[]): number[][] {
  const runs: number[][] = [];
  let run: number[] | null = null;
  slots.forEach((c, i) => {
    if (isSpecialsBlock(c)) {
      if (run) run.push(i);
      else runs.push((run = [i]));
    } else run = null;
  });
  return runs;
}

/**
 * Slot index → what that Specials block should read on this date.
 *
 * When the child has as many Specials blocks as they have specials, each
 * block takes its own in order. Otherwise every block shows the whole
 * list — a single 60-minute block that is really PE then Music reads
 * "PE / Music" rather than silently dropping one.
 */
export function specialsLabels(
  slots: (ScheduleCell | null)[],
  entries: string[],
  /** The date is marked as having no specials at all. */
  noSpecials = false,
): Record<number, string> {
  const runs = specialsRuns(slots);
  if (runs.length === 0) return {};
  const out: Record<number, string> = {};
  if (noSpecials) {
    for (const run of runs) for (const i of run) out[i] = "No Specials";
    return out;
  }
  if (entries.length === 0) return {};
  const perRun = runs.length === entries.length;
  runs.forEach((run, n) => {
    const label = perRun ? entries[n] : entries.join(" / ");
    for (const i of run) out[i] = label;
  });
  return out;
}

/** An empty grid with the usual four-day rotation. */
export function emptySpecialsGrid(): SpecialsGrid {
  return { days: ["A Day", "B Day", "C Day", "D Day"], cells: {} };
}
