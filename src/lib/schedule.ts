import type { Block, Schedule, SettingKind, Station, Weekday } from "../types";

/*
 * The board runs off the wall clock. Nothing here reads the clock itself —
 * every function takes "now" as minutes since midnight — so the whole thing is
 * testable and the runner is the only place that has to know what time it is.
 */

export const WEEKDAYS: { key: Weekday; label: string; short: string }[] = [
  { key: 1, label: "Monday", short: "Mon" },
  { key: 2, label: "Tuesday", short: "Tue" },
  { key: 3, label: "Wednesday", short: "Wed" },
  { key: 4, label: "Thursday", short: "Thu" },
  { key: 5, label: "Friday", short: "Fri" },
];

export const ALL_WEEKDAYS: Weekday[] = [1, 2, 3, 4, 5];

export const SETTING_KINDS: { key: SettingKind; label: string; hint: string }[] = [
  { key: "sped", label: "With me", hint: "Your resource time (INT-R). Counts toward SpEd minutes." },
  { key: "gen-ed", label: "Gen-Ed", hint: "In the general education classroom. Counts toward Gen-Ed minutes." },
  { key: "speech", label: "Speech", hint: "Out with the speech therapist." },
  { key: "ot", label: "OT", hint: "Out with the occupational therapist." },
  { key: "lunch", label: "Lunch", hint: "Extracurricular — lunch, recess." },
  { key: "specials", label: "Specials", hint: "Music, PE, art, library." },
];

export function emptySchedule(): Schedule {
  return { blocks: [], providers: [] };
}

/** Only time with you is in your room; everything else is out by default. */
export function defaultInRoom(kind: SettingKind): boolean {
  return kind === "sped";
}

/* ------------------------------- time ---------------------------------- */

/** "09:15" -> 555. NaN for anything unparseable. */
export function parseTime(value: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!m) return NaN;
  const hours = Number(m[1]);
  const minutes = Number(m[2]);
  if (hours > 23 || minutes > 59) return NaN;
  return hours * 60 + minutes;
}

/** 555 -> "9:15am". Twelve-hour, because that is how a school day is spoken. */
export function formatTime(totalMinutes: number): string {
  const wrapped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const hours24 = Math.floor(wrapped / 60);
  const minutes = wrapped % 60;
  const suffix = hours24 < 12 ? "am" : "pm";
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${String(minutes).padStart(2, "0")}${suffix}`;
}

/** 555 -> "09:15". The storage format, as opposed to formatTime's display one. */
export function toHHMM(totalMinutes: number): string {
  const wrapped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const hours = Math.floor(wrapped / 60);
  const minutes = wrapped % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function minutesNow(date: Date): number {
  return date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60;
}

/** Monday–Friday, or null at the weekend. */
export function weekdayOf(date: Date): Weekday | null {
  const day = date.getDay();
  return day >= 1 && day <= 5 ? (day as Weekday) : null;
}

export function runsOn(item: { weekdays: Weekday[] }, weekday: Weekday): boolean {
  return item.weekdays.includes(weekday);
}

function isLive(item: { start: string; end: string }, nowMinutes: number): boolean {
  const start = parseTime(item.start);
  const end = parseTime(item.end);
  if (Number.isNaN(start) || Number.isNaN(end)) return false;
  // Start inclusive, end exclusive, so back-to-back blocks never both match.
  return nowMinutes >= start && nowMinutes < end;
}

export function minutesLeft(item: { end: string }, nowMinutes: number): number {
  const end = parseTime(item.end);
  if (Number.isNaN(end)) return 0;
  return Math.max(0, end - nowMinutes);
}

export function durationOf(item: { start: string; end: string }): number {
  const start = parseTime(item.start);
  const end = parseTime(item.end);
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return 0;
  return end - start;
}

/** 0 at the start of a block, 1 at its end. Drives the progress bar. */
export function blockProgress(
  item: { start: string; end: string },
  nowMinutes: number,
): number {
  const start = parseTime(item.start);
  const end = parseTime(item.end);
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return 0;
  return Math.min(1, Math.max(0, (nowMinutes - start) / (end - start)));
}

/* ------------------------------ queries -------------------------------- */

function byStart(a: Block, b: Block): number {
  return parseTime(a.start) - parseTime(b.start);
}

/** Every block running right now, in time order. */
export function liveBlocks(
  schedule: Schedule,
  weekday: Weekday,
  nowMinutes: number,
): Block[] {
  return schedule.blocks
    .filter((b) => runsOn(b, weekday) && isLive(b, nowMinutes))
    .sort(byStart);
}

export function blocksOnDay(schedule: Schedule, weekday: Weekday): Block[] {
  return schedule.blocks.filter((b) => runsOn(b, weekday)).sort(byStart);
}

/** Blocks a given child is in on a given day. */
export function blocksForStudent(
  schedule: Schedule,
  studentId: string,
  weekday: Weekday,
): Block[] {
  return blocksOnDay(schedule, weekday).filter((b) =>
    b.studentIds.includes(studentId),
  );
}

/** The next block any of these children are in today, for the "up next" line. */
export function nextBlockFor(
  schedule: Schedule,
  studentIds: string[],
  weekday: Weekday,
  nowMinutes: number,
): Block | null {
  const ids = new Set(studentIds);
  return (
    schedule.blocks
      .filter(
        (b) =>
          runsOn(b, weekday) &&
          parseTime(b.start) > nowMinutes &&
          b.studentIds.some((id) => ids.has(id)),
      )
      .sort(byStart)[0] ?? null
  );
}

/**
 * Which side of the board each live block belongs on. This is the whole of the
 * "where is everyone" question: a block is with you, or it is not.
 */
export function splitByRoom(
  blocks: Block[],
  stations: Station[],
): { inRoom: Block[]; away: Block[] } {
  const byId = new Map(stations.map((s) => [s.id, s]));
  const inRoom: Block[] = [];
  const away: Block[] = [];
  for (const block of blocks) {
    const station = block.stationId ? byId.get(block.stationId) : null;
    if (station && !station.inRoom) away.push(block);
    else inRoom.push(block);
  }
  return { inRoom, away };
}

/** Children on the roster who are not in any block right now. */
export function unscheduledStudents(
  studentIds: string[],
  live: Block[],
): string[] {
  const busy = new Set(live.flatMap((b) => b.studentIds));
  return studentIds.filter((id) => !busy.has(id));
}

/* ----------------------------- validation ------------------------------ */

export type ScheduleIssue =
  | { kind: "bad-time"; blockId: string }
  | { kind: "no-station"; blockId: string }
  | { kind: "no-students"; blockId: string };

/**
 * Only what the editor can see on its own. Anything needing the roster — a child
 * in two places, an adult double-booked, IEP minutes — belongs to the warnings
 * engine in lib/warnings.ts, and duplicating it here would mean two answers.
 */
export function validateSchedule(schedule: Schedule): ScheduleIssue[] {
  const issues: ScheduleIssue[] = [];
  for (const block of schedule.blocks) {
    if (durationOf(block) === 0) issues.push({ kind: "bad-time", blockId: block.id });
    if (!block.stationId) issues.push({ kind: "no-station", blockId: block.id });
    if (block.studentIds.length === 0)
      issues.push({ kind: "no-students", blockId: block.id });
  }
  return issues;
}

export function issuesForBlock(
  issues: ScheduleIssue[],
  blockId: string,
): ScheduleIssue[] {
  return issues.filter((i) => i.blockId === blockId);
}

export function describeIssue(issue: ScheduleIssue): string {
  switch (issue.kind) {
    case "bad-time":
      return "Check the times — the end must come after the start";
    case "no-station":
      return "No place set";
    case "no-students":
      return "Nobody in this block";
  }
}
