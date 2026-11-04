/**
 * The chess clock behind the on-task tool.
 *
 * Two clocks and only one of them runs: tap "On task" and that one
 * counts, tap "Off task" and the time switches over, exactly as a chess
 * timer hands the move across. Pause stops both, and paused time counts
 * as NEITHER — a fire drill in the middle of an observation is not off
 * task, and letting it land in either column would quietly change the
 * number the whole tool exists to report.
 *
 * The banked seconds are kept separately from the running clock's start
 * time, and the elapsed reading is always `now` minus that start. A
 * counter that added a second per tick would lose time the moment the
 * tab was backgrounded, which a browser throttles to once a minute or
 * stops altogether — and an observation that quietly under-reports is
 * worse than one that will not run.
 */
export interface OnTaskRun {
  /** Seconds already banked on each clock. */
  on: number;
  off: number;
  /** Which clock is running; null while paused or before the start. */
  running: "on" | "off" | null;
  /** When the running clock started, in ms. Null when nothing runs. */
  since: number | null;
}

export const emptyRun = (): OnTaskRun => ({
  on: 0,
  off: 0,
  running: null,
  since: null,
});

/** What the two clocks read at `now`, banked plus the one still going. */
export function elapsed(run: OnTaskRun, now: number): { on: number; off: number } {
  const live =
    run.running && run.since !== null
      ? Math.max(0, Math.floor((now - run.since) / 1000))
      : 0;
  return {
    on: run.on + (run.running === "on" ? live : 0),
    off: run.off + (run.running === "off" ? live : 0),
  };
}

/**
 * Hand the clock over. Banks whatever the running one has collected,
 * then starts the side asked for — or none of them, which is the pause.
 *
 * Tapping the side that is already running is deliberately a no-op
 * rather than a stop: these are two big buttons pressed while watching
 * a child, not the screen, and a double-tap must not silently stop the
 * observation.
 */
export function switchTo(
  run: OnTaskRun,
  side: "on" | "off" | null,
  now: number,
): OnTaskRun {
  if (side !== null && run.running === side) return run;
  const banked = elapsed(run, now);
  return {
    on: banked.on,
    off: banked.off,
    running: side,
    since: side === null ? null : now,
  };
}

/**
 * Percent of the WATCHED time spent on task — on over on-plus-off, with
 * paused time in neither. Null until there is something to divide by,
 * because 0 of 0 is not 0%.
 */
export function pctOnTask(on: number, off: number): number | null {
  const total = on + off;
  if (total <= 0) return null;
  return Math.round((on / total) * 100);
}

/** m:ss, or h:mm:ss once an observation runs past the hour. */
export function fmtClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

/**
 * Seconds left of a set observation, or null when it is open-ended.
 *
 * The window is the WHOLE observation — on plus off — because what was
 * set is "watch this child for ten minutes", not "collect ten minutes
 * of work". Paused time does not run it down, so stepping away does not
 * eat the observation.
 */
export function remaining(
  run: OnTaskRun,
  targetSec: number | null,
  now: number,
): number | null {
  if (targetSec === null) return null;
  const { on, off } = elapsed(run, now);
  return Math.max(0, targetSec - on - off);
}

/** Minutes, to one decimal, for printing beside a percentage. */
export const asMinutes = (seconds: number): string =>
  (Math.round((seconds / 60) * 10) / 10).toFixed(1);
