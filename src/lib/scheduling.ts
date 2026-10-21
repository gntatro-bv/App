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
  /** Only set when merged with `keepAbsent`: the child is out for this run. */
  absent?: boolean;
}

/**
 * A cell that holds nothing but a lock. Locking a deliberately-empty
 * slot has to be recorded somewhere, and the slot itself is the only
 * honest place — but it is not painted time, so every reader that
 * counts or draws the day has to look past it.
 */
export function isLockOnly(cell: ScheduleCell | null | undefined): boolean {
  return (
    !!cell &&
    !!cell.locked &&
    !cell.activity.trim() &&
    !cell.service &&
    !cell.staffId &&
    !cell.absent
  );
}

/** Merge a student's day of 15-min slots into contiguous blocks, joined
 * when the activity + staff + service (+ plan flag) match end to end.
 *
 * Absent slots are skipped unless `keepAbsent` is set. Counting and
 * planning want them gone; the board wants them drawn, blacked out, so a
 * child who is out reads as out rather than as an empty square. */
export function mergeStudentDay(
  slots: (ScheduleCell | null)[],
  studentId: string,
  slotTimes: string[],
  { keepAbsent = false }: { keepAbsent?: boolean } = {},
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
    if (!c || (c.absent && !keepAbsent) || (!c.absent && !c.activity.trim())) {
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
    activity: r.cell.absent
      ? r.cell.activity.trim() || "Absent"
      : r.cell.activity,
    service: r.cell.service,
    staffId: r.cell.staffId,
    studentId,
    needsPlan: r.cell.needsPlan,
    ...(r.cell.absent ? { absent: true } : {}),
  }));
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
