import type {
  Course,
  CourseItem,
  DayKey,
  DaySchedule,
  MasterSchedule,
  ScheduleCell,
  ScheduleOverrides,
  SchoolCalendar,
  Service,
} from "../types";
import { DAYS } from "../types";

/** A run of consecutive same-content schedule slots, as a time range. */
export interface ScheduleBlock {
  time: string;
  /** First slot index of the run — for chronological sorting. */
  startSlot: number;
  activity: string;
  service: Service | "";
  /** Covering staff (id on the master grid; resolved to a name for paras). */
  staffId?: string;
  studentId: string;
  needsPlan?: boolean;
}

/** Merge a student's day of 15-min slots into contiguous blocks, joined
 * when the activity + staff + service (+ plan flag) match end to end. */
export function mergeStudentDay(
  slots: (ScheduleCell | null)[],
  studentId: string,
  slotTimes: string[],
): ScheduleBlock[] {
  const key = (c: ScheduleCell) =>
    `${c.activity}|${c.staffId ?? ""}|${c.service}|${c.absent ? "A" : ""}|${
      c.needsPlan ? "P" : ""
    }`;
  const runs: { start: number; end: number; cell: ScheduleCell }[] = [];
  let run: { start: number; end: number; cell: ScheduleCell; k: string } | null =
    null;
  slots.forEach((c, i) => {
    // Skip empty and absent slots — neither is a real assignment to show.
    if (!c || c.absent || !c.activity.trim()) {
      if (run) runs.push(run);
      run = null;
      return;
    }
    const k = key(c);
    if (run && run.k === k) run.end = i;
    else {
      if (run) runs.push(run);
      run = { start: i, end: i, cell: c, k };
    }
  });
  if (run) runs.push(run);
  return runs.map((r) => ({
    time: `${slotTimes[r.start].split("-")[0]}–${
      slotTimes[r.end].split("-")[1]
    }`,
    startSlot: r.start,
    activity: r.cell.activity,
    service: r.cell.service,
    staffId: r.cell.staffId,
    studentId,
    needsPlan: r.cell.needsPlan,
  }));
}

/**
 * Minutes past midnight for a school-day clock label ("8:40", "1:15").
 * The grid's labels carry no am/pm, so anything before 7 is afternoon.
 */
export function clockMinutes(label: string): number | null {
  const m = label.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 12 || min > 59) return null;
  if (h < 7) h += 12; // 1:15 is after lunch, not before dawn
  return h * 60 + min;
}

/** The inverse: 795 → "1:15". */
export function clockLabel(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(minutes % 60).padStart(2, "0")}`;
}

/** A block's "8:40–9:00" range as minutes, or null if it can't be read. */
export function parseTimeRange(
  time: string,
): { start: number; end: number } | null {
  const parts = time.split(/[–—-]/);
  if (parts.length !== 2) return null;
  const start = clockMinutes(parts[0]);
  const end = clockMinutes(parts[1]);
  if (start === null || end === null || end <= start) return null;
  return { start, end };
}

/** One row of a board: an atomic slice of the day between two
 * consecutive block boundaries. */
export interface BoardRow {
  start: number;
  end: number;
  /** "11:00–11:15" */
  label: string;
}

/** One table cell: the block(s) starting at this row, and how many rows
 * they run for. `blocks` is empty for a free period. */
export interface BoardCell<T> {
  span: number;
  blocks: T[];
}

export interface BoardLayout<T> {
  rows: BoardRow[];
  /** columns[i][j] — column i's cells in row order; spans sum to rows.length. */
  columns: BoardCell<T>[][];
  /** Blocks in a known column whose time couldn't be read, so the caller
   * can surface them instead of dropping them. */
  unplaced: T[];
}

/**
 * Lay blocks out as a timetable: one row per distinct start/end boundary
 * in the day, each block spanning the rows it actually covers.
 *
 * A row per distinct *time string* would give an hour-long Special its
 * own row and scatter the quarter-hour blocks around it, so nothing on
 * one line happens at the same time. Splitting on boundaries instead
 * means every column reads down the same clock.
 */
export function boardLayout<T extends { time: string }>(
  blocks: T[],
  columns: string[],
  columnOf: (block: T) => string,
): BoardLayout<T> {
  const unplaced: T[] = [];
  const placed: { block: T; start: number; end: number; col: number }[] = [];
  for (const block of blocks) {
    const col = columns.indexOf(columnOf(block));
    if (col < 0) continue; // nobody on the board to show it under
    const range = parseTimeRange(block.time);
    if (range) placed.push({ block, col, ...range });
    else unplaced.push(block);
  }

  const bounds = [
    ...new Set(placed.flatMap((p) => [p.start, p.end])),
  ].sort((a, b) => a - b);
  const rows: BoardRow[] = bounds.slice(0, -1).map((start, i) => ({
    start,
    end: bounds[i + 1],
    label: `${clockLabel(start)}–${clockLabel(bounds[i + 1])}`,
  }));

  const laid = columns.map((_, col) => {
    const mine = placed
      .filter((p) => p.col === col)
      .sort((a, b) => a.start - b.start || a.end - b.end);
    const cells: BoardCell<T>[] = [];
    let r = 0;
    while (r < rows.length) {
      const here = mine.filter((p) => p.start === rows[r].start);
      if (here.length === 0) {
        cells.push({ span: 1, blocks: [] });
        r++;
        continue;
      }
      let end = Math.max(...here.map((p) => p.end));
      // A double-booking that starts partway through cuts this cell
      // short, so every column still adds up to the same row count.
      const next = mine.find((p) => p.start > rows[r].start);
      if (next && next.start < end) end = next.start;
      let span = 0;
      while (r + span < rows.length && rows[r + span].start < end) span++;
      span = Math.max(1, span);
      cells.push({ span, blocks: here.map((p) => p.block) });
      r += span;
    }
    return cells;
  });

  return { rows, columns: laid, unplaced };
}

/** A distinct instructional group flagged on the schedule as needing a
 * lesson plan: a (time, activity) shared by one or more students. */
export interface FlaggedGroup {
  /** Stable id for dedupe against plan rows: activity@time. */
  key: string;
  time: string;
  activity: string;
  studentNames: string[];
}

/** Every "needs a plan" group across the master week, deduped by
 * (time, activity) and listing the students who share it. */
export function flaggedGroups(
  master: MasterSchedule,
  students: { id: string; name: string; archived?: boolean }[],
  slotTimes: string[],
): FlaggedGroup[] {
  const byKey = new Map<string, FlaggedGroup>();
  for (const d of DAYS) {
    const day = master[d.key] ?? {};
    for (const st of students) {
      if (st.archived) continue;
      const slots = day[st.id];
      if (!slots) continue;
      for (const b of mergeStudentDay(slots, st.id, slotTimes)) {
        if (!b.needsPlan) continue;
        const key = `${b.activity}@${b.time}`;
        const g =
          byKey.get(key) ??
          { key, time: b.time, activity: b.activity, studentNames: [] };
        if (!g.studentNames.includes(st.name)) g.studentNames.push(st.name);
        byKey.set(key, g);
      }
    }
  }
  return [...byKey.values()].sort((a, b) =>
    a.time === b.time ? a.activity.localeCompare(b.activity) : a.time < b.time ? -1 : 1,
  );
}

/**
 * The schedule actually in effect on a date: its override if one
 * exists, otherwise the default week's grid for that weekday.
 * Returns null for weekends.
 */
export function effectiveDaySchedule(
  master: MasterSchedule,
  overrides: ScheduleOverrides,
  date: string,
): DaySchedule | null {
  if (overrides[date]) return overrides[date];
  const dk = dayKeyOf(date);
  return dk ? master[dk] : null;
}

const DAY_BY_WEEKDAY: (DayKey | null)[] = [
  null, // Sunday
  "mon",
  "tue",
  "wed",
  "thu",
  "fri",
  null, // Saturday
];

/** Parse an ISO date as local (avoids UTC off-by-one from new Date(iso)). */
export function parseISO(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function toISO(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function dayKeyOf(iso: string): DayKey | null {
  return DAY_BY_WEEKDAY[parseISO(iso).getDay()];
}

/** Every class day in the term: school weekdays minus no-school days. */
export function classDays(calendar: SchoolCalendar): string[] {
  if (!calendar.termStart || !calendar.termEnd) return [];
  const out: string[] = [];
  const end = parseISO(calendar.termEnd);
  const d = parseISO(calendar.termStart);
  while (d <= end) {
    const iso = toISO(d);
    const dk = DAY_BY_WEEKDAY[d.getDay()];
    if (dk && calendar.schoolDays.includes(dk) && !(iso in calendar.noSchoolDays)) {
      out.push(iso);
    }
    d.setDate(d.getDate() + 1);
  }
  return out;
}

/**
 * Every date school is in session for THIS classroom: the term's class
 * days plus ESY days (weekdays inside the ESY window, minus no-school
 * dates). Drives weekly plans, the data grid, and pause math — but NOT
 * Year Planner course flow, which stays inside the regular term.
 */
export function sessionDays(calendar: SchoolCalendar): string[] {
  const days = new Set(classDays(calendar));
  if (calendar.esyStart && calendar.esyEnd) {
    const end = parseISO(calendar.esyEnd);
    const d = parseISO(calendar.esyStart);
    while (d <= end) {
      const iso = toISO(d);
      const dk = DAY_BY_WEEKDAY[d.getDay()];
      if (
        dk &&
        calendar.schoolDays.includes(dk) &&
        !(iso in calendar.noSchoolDays)
      ) {
        days.add(iso);
      }
      d.setDate(d.getDate() + 1);
    }
  }
  return [...days].sort();
}

/** Inside the school year OR the ESY window (ESY days aren't "greyed"). */
export function inSession(calendar: SchoolCalendar, date: string): boolean {
  const inTerm =
    !!calendar.termStart &&
    !!calendar.termEnd &&
    date >= calendar.termStart &&
    date <= calendar.termEnd;
  const inEsy =
    !!calendar.esyStart &&
    !!calendar.esyEnd &&
    date >= calendar.esyStart &&
    date <= calendar.esyEnd;
  return inTerm || inEsy;
}

/** Rotation label for a class day (A/B/…), or "" when no rotation. */
export function rotationOf(calendar: SchoolCalendar, date: string): string {
  if (calendar.rotationLabels.length === 0) return "";
  const days = classDays(calendar);
  const i = days.indexOf(date);
  if (i < 0) return "";
  return calendar.rotationLabels[i % calendar.rotationLabels.length];
}

/** The dates a specific course actually meets. */
export function courseMeetingDates(
  calendar: SchoolCalendar,
  course: Course,
): string[] {
  // Courses stay inside the regular term unless they opt into ESY.
  const all = course.includeEsy ? sessionDays(calendar) : classDays(calendar);
  const rot = calendar.rotationLabels;
  return all.filter((iso, i) => {
    const dk = dayKeyOf(iso);
    if (!dk || !course.meetingDays.includes(dk)) return false;
    if (iso in course.skipDates) return false;
    if (course.meetingRotation.length > 0 && rot.length > 0) {
      if (!course.meetingRotation.includes(rot[i % rot.length])) return false;
    }
    return true;
  });
}

export interface ScheduledItem {
  item: CourseItem;
  /** Position in course.items (stable handle for edits). */
  index: number;
  /** null = overflow: past the last meeting date, i.e. unscheduled. */
  date: string | null;
  pinned: boolean;
}

/**
 * Assign dates to a course's ordered items. Pinned lessons claim their
 * pinnedDate; everything else flows through the remaining meeting dates
 * in array order, skipping pinned dates. Items that run out of dates get
 * date: null (shown as "unscheduled" — nothing is ever deleted).
 */
export function assignDates(
  calendar: SchoolCalendar,
  course: Course,
): ScheduledItem[] {
  const meetings = courseMeetingDates(calendar, course);
  const pinnedDates = new Set(
    course.items
      .filter((it) => it.kind === "lesson" && it.pinnedDate)
      .map((it) => (it.kind === "lesson" ? it.pinnedDate! : "")),
  );
  const flowDates = meetings.filter((d) => !pinnedDates.has(d));

  let cursor = 0;
  const result: ScheduledItem[] = course.items.map((item, index) => {
    if (item.kind === "lesson" && item.pinnedDate) {
      return { item, index, date: item.pinnedDate, pinned: true };
    }
    const date = cursor < flowDates.length ? flowDates[cursor] : null;
    cursor++;
    return { item, index, date, pinned: false };
  });
  // Present in chronological order (pins may sit anywhere in the array).
  return [...result].sort((a, b) => {
    if (a.date === null && b.date === null) return a.index - b.index;
    if (a.date === null) return 1;
    if (b.date === null) return -1;
    return a.date === b.date ? a.index - b.index : a.date < b.date ? -1 : 1;
  });
}

/** How many items would end up unscheduled after a hypothetical items list. */
export function overflowCount(
  calendar: SchoolCalendar,
  course: Course,
  items: CourseItem[],
): number {
  return assignDates(calendar, { ...course, items }).filter(
    (s) => s.date === null,
  ).length;
}

/** Monday of the week containing this date. */
export function mondayOfISO(iso: string): string {
  const d = parseISO(iso);
  const wd = d.getDay();
  d.setDate(d.getDate() - (wd === 0 ? 6 : wd - 1));
  return toISO(d);
}

/**
 * Mondays of every school-year week that has at least one class day.
 * Weeks outside the term or entirely no-school (breaks) don't appear.
 */
export function schoolWeeks(
  calendar: SchoolCalendar,
): { monday: string; classDayCount: number }[] {
  const byMonday = new Map<string, number>();
  // ESY weeks count too, so summer plans can be created and stepped to.
  for (const d of sessionDays(calendar)) {
    const m = mondayOfISO(d);
    byMonday.set(m, (byMonday.get(m) ?? 0) + 1);
  }
  return [...byMonday.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([monday, classDayCount]) => ({ monday, classDayCount }));
}

export function formatDate(iso: string): string {
  return parseISO(iso).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export const ALL_DAYS: DayKey[] = DAYS.map((d) => d.key);
