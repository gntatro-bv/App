import type { LitPointer } from "./literacy";
/** A session-type id. Built-ins ("reading", "math"…) plus any custom
 * subjects the teacher adds in the Session Key editor. */
export type SessionType = string;

export type CellStyle = "normal" | "pullout" | "unavailable";

export type DayKey = "mon" | "tue" | "wed" | "thu" | "fri";

/** IEP service categories tracked for weekly minutes. "extra"
 * (Extracurricular) covers lunch and other non-instructional coverage:
 * it is staffed and scheduled like everything else, but its minutes are
 * counted separately from instructional service time. */
export type Service =
  | "sped"
  | "genEd"
  | "genEdNS"
  | "speech"
  | "ot"
  | "pt"
  | "extra";

export const SERVICES: { key: Service; label: string }[] = [
  { key: "sped", label: "SPED (INT-R)" },
  { key: "genEd", label: "Gen Ed" },
  { key: "genEdNS", label: "Gen Ed (No Support)" },
  { key: "speech", label: "Speech/Language" },
  { key: "ot", label: "OT" },
  { key: "pt", label: "PT" },
  { key: "extra", label: "Extracurricular" },
];

/** Minutes per 15-minute schedule block. */
export const MINUTES_PER_SLOT = 15;

/** Rows in the program schedule grid: 8:40–9:00 then 15-minute blocks
 * through 3:45. */
export const SLOT_COUNT = 28;

/**
 * Minutes a schedule slot carries. The first row cheats: it runs
 * 8:40–9:00 (20 min) so the student day 8:40–3:45 totals 425 minutes.
 */
export function slotMinutes(slot: number): number {
  return slot === 0 ? 20 : MINUTES_PER_SLOT;
}

export interface GoalDef {
  id: string;
  label: string;
  /** percent = % with +/− tally; numeric = raw 0–max; count = teacher-run
   * timed window ("prompts in 10 minutes") where fewer is better. */
  type: "percent" | "numeric" | "count";
  max: number;
  /** Timed-count goals: the window length in minutes (default 10). */
  windowMin?: number;
  /**
   * The IEP criterion — what "met" actually is, in the goal's own units.
   *
   * Separate from `max`, which is only how tall the graph is. Without
   * it a parent reads "73%" with nothing to measure it against, and
   * nobody can say whether that is most of the way there or already
   * past. On a timed-count goal, where fewer is better, it is a
   * ceiling: at most this many prompts.
   */
  target?: number;
  /**
   * Where the child started — the present level written into the IEP.
   *
   * It is the other half of `target`: on its own a goal line says what
   * "met" is but nothing about how far there was to come, and a parent
   * reading 62% against a goal of 80% cannot tell whether that is most
   * of the journey or none of it. Drawn on the report as its own
   * reference line, under the data, so the graph reads from where the
   * child was to where the IEP says they are going. Blank means no
   * line, like `target`.
   */
  baseline?: number;
  /** When true, this goal is hidden from the para page — only the teacher
   * enters scores for it (e.g. executive functioning). */
  teacherOnly?: boolean;
  /** Written how-to shown behind the ⓘ button on the para page. */
  directions?: string;
  /** Video model (Google Drive/YouTube link) behind the ⓘ button. */
  videoUrl?: string;
  /** Example photos (small data URLs) placed in the text via "Photo N:". */
  photos?: string[];
  /** Hidden on the para page until this date (pause after over-practice). */
  pausedUntil?: string;
  /** Turn this goal into something other adults can rate. Present = the
   * goal offers a rubric; absent = it does not, and nothing about the
   * goal changes. */
  rubric?: RubricDef;
}

/**
 * A note beside the day — a meeting, a visitor, a thing the week does
 * not normally have.
 *
 * It lives on a DATE and never on the default week. A note is the
 * exception to the week, not part of it: a standing Tuesday meeting
 * would be a block on somebody's column, and an IEP meeting next
 * Thursday must not come back every Thursday after that.
 *
 * It is a range rather than one slot per note, because a meeting is
 * three quarters of an hour and typing the same words into four cells
 * is not a thing anybody would do twice.
 */
export interface ScheduleNote {
  id: string;
  /** Slot range it covers, both ends inclusive. */
  from: number;
  to: number;
  text: string;
  /** Adults who are in it. Ids, resolved to names when pushed — a
   * board has no staff list to look one up in. */
  staffIds?: string[];
}

/**
 * One finished run of the on-task timer.
 *
 * Deliberately NOT a goal: it is its own record with its own history,
 * so it does not need a criterion, does not land on the parent report,
 * and does not have to pretend a percentage of a ten-minute window is
 * the same kind of number as a percentage of trials.
 */
export interface OnTaskSession {
  id: string;
  /** The school day it was run on. */
  date: string;
  /** ISO timestamp it was saved, so two runs on one day keep order. */
  at: string;
  /** Seconds on task and off task. Paused time is in neither, so these
   * two are the whole of what was watched. */
  on: number;
  off: number;
  /** Times the child had to be prompted during it. */
  prompts: number;
  /** The window that was set, in seconds; absent when it ran open. */
  target?: number;
  /** What was happening — "independent math", "carpet time". */
  activity?: string;
  note?: string;
}

/** One row of a rubric — the thing a rater gives a level to. */
export interface RubricCategory {
  id: string;
  label: string;
  /** A line of clarification under the category, for staff who do not
   * live in this child's IEP. */
  help?: string;
  /**
   * Written-out rubrics only: what each level looks like for THIS
   * category, index-aligned with `levels`. A blank or missing entry
   * falls back to the shared level name, so a half-written rubric is
   * still answerable.
   */
  cells?: string[];
}

/**
 * A rubric hangs off a goal, because that is the thing being judged.
 *
 * It comes in two shapes, and which one is right depends on the goal:
 *
 * - "shared" names the levels once for the whole rubric, and every
 *   category is judged against those same words. Quick to write, quick
 *   to tap, and right when the categories are alike.
 * - "cells" writes out every box — what a 1, a 2, a 3 looks like for
 *   each category separately. Slower to set up and the only honest way
 *   to ask about executive functioning, where "usually" means something
 *   different for starting a task than it does for packing a bag.
 *
 * The scale length is per rubric (3–6) either way: level 1 is always
 * the low end and `levels.length` is the top, which is what lets two
 * rubrics of different lengths be compared at all.
 */
export interface RubricDef {
  /** 3–6 labels, low to high. The index + 1 is the score. */
  levels: string[];
  categories: RubricCategory[];
  /** Missing = "shared", so every rubric written before this existed
   * keeps behaving exactly as it did. */
  style?: "shared" | "cells";
}

/** Who is asked about which child. */
export interface RubricRoundItem {
  studentId: string;
  goalId: string;
  /** The raters asked about this child. Empty or missing = all of the
   * round's raters — a PE teacher need not be asked about everyone. */
  raters?: string[];
}

/**
 * One send: a rubric (or several) put in front of named staff with a
 * date to answer by.
 *
 * A round is the unit of comparison — October's round against January's
 * — so it keeps its own rater list and its own items even if the goal's
 * rubric is later rewritten.
 */
export interface RubricRound {
  id: string;
  name: string;
  /** ISO date it was opened. */
  opened: string;
  /** ISO date, inclusive: the last day answers are taken. Past it, the
   * link says the round has closed until the teacher reopens it. */
  due: string;
  /** Set when the teacher shuts it early. Cleared by reopening. */
  closedAt?: string;
  /** Names typed by the teacher. These are colleagues, not app staff —
   * a specials teacher has no account and needs none. */
  raters: string[];
  items: RubricRoundItem[];
  /** Four digits, sent alongside the link. Empty = no code. */
  code?: string;
  /** The round's own encryption key — the only key its link carries, so
   * a colleague answering it cannot open anything else in the room.
   * Made on the first send; a round sent before encryption gets one then. */
  key?: string;
  /** A line of context at the top of the form. */
  note?: string;
  /** When this round was last put where the raters can reach it. */
  sentAt?: string;
  /** A fingerprint of what was sent. The date, the names and the
   * children all live in the pushed row, so changing any of them here
   * leaves the link showing the old ones until Send is tapped — and the
   * card has to say so rather than let a reopened round look live. */
  sentMark?: string;
}

/**
 * One rater's level for one category of one child, in one round.
 *
 * Flat and append-only, exactly as it travels: a rater who changes their
 * mind writes a newer row and the newest wins, so nothing has to be
 * edited in place on a table several people are writing to at once.
 */
export interface RubricResponse {
  roundId: string;
  studentId: string;
  goalId: string;
  categoryId: string;
  rater: string;
  value: number;
  /** ISO timestamp — what decides which answer is the current one. */
  at: string;
  /** The rater's note about this child, repeated on each of their rows
   * so the newest answer always carries the newest words. */
  comment?: string;
}

/** A therapy routine task (stander, floor, peanut…) checked off once per day. */
export interface PtItem {
  id: string;
  label: string;
  /** Prescribed frequency, e.g. 3 = 3×/week. Optional. */
  weeklyTarget?: number;
  /** Written how-to shown behind the ⓘ button on the para page. */
  directions?: string;
  /** Video model (Google Drive/YouTube link) behind the ⓘ button. */
  videoUrl?: string;
  /** Example photos (small data URLs) placed in the text via [photo N]. */
  photos?: string[];
}

/** itemId → dateISO → who did it + when (once per day). */
export type RoutineLog = Record<
  string,
  Record<string, { by: string; at?: string }>
>;

/** The check-off routines (PT/OT/Speech) a student can have on the para
 * page. Each has its own enable flag, item list, and log on Student, named
 * `${key}Enabled` / `${key}Items` / `${key}Log`. */
/** Services logged as "missed" on a kid's Data Tracker (minutes owed). */
export type MissedServiceKey = "intr" | "genEd" | "para";
export const MISSED_SERVICES: { key: MissedServiceKey; label: string }[] = [
  { key: "intr", label: "INT-R" },
  { key: "genEd", label: "Gen Ed" },
  { key: "para", label: "Para Support" },
];

/**
 * One missed session. A list rather than a date→service map, because a
 * kid can lose the same service twice in a day (pulled at 9:15, again
 * after lunch) and each occasion has its own time and its own reason.
 */
export interface MissedService {
  id: string;
  /** ISO date it was missed. */
  date: string;
  /** Clock time it happened, "HH:MM" 24h as <input type="time"> gives it.
   * Optional: a miss noticed after the fact may not have one. */
  time?: string;
  service: MissedServiceKey;
  /** Minutes owed — what the comp-ed totals and District Report count. */
  minutes: number;
  /** What was missed, in your words ("small-group phonics"). */
  what?: string;
  /** Why it was missed ("para out, no coverage"). Stays on this screen —
   * deliberately not in the District or parent reports. */
  why?: string;
}

export type TherapyKey = "pt" | "ot" | "slp";
export const THERAPIES: { key: TherapyKey; label: string; icon: string }[] = [
  { key: "pt", label: "PT", icon: "🦵" },
  { key: "ot", label: "OT", icon: "✋" },
  { key: "slp", label: "Speech/Language", icon: "💬" },
];

/**
 * A saved "what if" copy of the whole week — a test schedule.
 *
 * Holds the master grid and the staff lunch/plan blocks together, because
 * a coverage experiment almost always moves both. Per-date overrides are
 * deliberately NOT here: those record what actually happened on a real
 * date, and a hypothetical week has no business inventing them.
 */
export interface Scenario {
  id: string;
  name: string;
  createdAt: string;
  masterSchedule: MasterSchedule;
  staffTime: StaffTime;
}

export interface Student {
  id: string;
  /** Short display name used in schedule columns (e.g. "Emery"). */
  name: string;
  fullName: string;
  /** Hex color for this student's lessons on the Calendar. */
  color?: string;
  /** Gen-ed/homeroom teacher — shown under the name on the schedule. */
  teacher?: string;
  /** Annual IEP date — the parent report can pull IEP-date-to-today. */
  iepDate?: string;
  /** Hidden from the active roster, schedule, and para page; data kept. */
  archived?: boolean;
  /** Show the on-task timer on this child's Data Tracker. Off by
   * default: it is a tool for the children being watched for it, and a
   * panel on every card is a panel nobody reads. */
  onTaskEnabled?: boolean;
  /** Finished on-task observations, newest last. */
  onTask?: OnTaskSession[];
  /** Required IEP service minutes per week. */
  targets: Record<Service, number>;
  /** IEP goal definitions — used by data logging. */
  goals: GoalDef[];
  /** Collected data points: goalId → dateISO → value. */
  data: Record<string, Record<string, number>>;
  /** Who logged a point (para name), when it came in via sync. */
  dataBy?: Record<string, Record<string, string>>;
  /** Raw tallies behind percent scores: goalId → dateISO → correct/attempts.
   * Only present when the +/− trial buttons were used. */
  dataTrials?: Record<string, Record<string, { c: number; a: number }>>;
  /** Para note sent with a score: goalId → dateISO → text. */
  dataNotes?: Record<string, Record<string, string>>;
  /** Missed-services log, newest first is a display choice — stored as
   * logged. Replaced `missedServices` in v15. */
  missedLog?: MissedService[];
  /** Legacy (pre-v15): dateISO → service → minutes owed. Read only by the
   * migration that folds it into `missedLog`. */
  missedServices?: Record<string, Partial<Record<MissedServiceKey, number>>>;
  /** Show the PT/OT/Speech routine sections on the para page (per therapy). */
  ptEnabled?: boolean;
  ptItems?: PtItem[];
  ptLog?: RoutineLog;
  otEnabled?: boolean;
  otItems?: PtItem[];
  otLog?: RoutineLog;
  slpEnabled?: boolean;
  slpItems?: PtItem[];
  slpLog?: RoutineLog;
}

/** Typed accessor for a student's per-therapy routine fields. */
export function therapyOf(
  s: Student,
  key: TherapyKey,
): { enabled?: boolean; items?: PtItem[]; log?: RoutineLog } {
  if (key === "ot")
    return { enabled: s.otEnabled, items: s.otItems, log: s.otLog };
  if (key === "slp")
    return { enabled: s.slpEnabled, items: s.slpItems, log: s.slpLog };
  return { enabled: s.ptEnabled, items: s.ptItems, log: s.ptLog };
}

/** Build a Student patch setting one therapy's enable flag and/or items. */
export function therapyPatch(
  key: TherapyKey,
  patch: { enabled?: boolean; items?: PtItem[] },
): Partial<Student> {
  const out: Partial<Student> = {};
  if (patch.enabled !== undefined) {
    if (key === "pt") out.ptEnabled = patch.enabled;
    else if (key === "ot") out.otEnabled = patch.enabled;
    else out.slpEnabled = patch.enabled;
  }
  if (patch.items !== undefined) {
    if (key === "pt") out.ptItems = patch.items;
    else if (key === "ot") out.otItems = patch.items;
    else out.slpItems = patch.items;
  }
  return out;
}

/** Build a Student patch replacing one therapy's whole log map. */
export function therapyLogPatch(
  key: TherapyKey,
  log: RoutineLog,
): Partial<Student> {
  if (key === "pt") return { ptLog: log };
  if (key === "ot") return { otLog: log };
  return { slpLog: log };
}

/** A staff member who can cover schedule blocks (teacher or para). */
export interface StaffMember {
  id: string;
  name: string;
  /** Hex color, e.g. "#faca9c" — colors every block they cover. */
  color: string;
  isTeacher?: boolean;
  /** Paras only appear as choices while checked (active). */
  active: boolean;
  /** Personal PIN a para types once per device before logging scores. */
  pin?: string;
  /** Half-time paras who work through without a duty-free lunch — their
   * row is tracked but never flagged short. */
  noLunch?: boolean;
}

/** Max paras alongside the teacher. */
export const MAX_PARAS = 9;

/**
 * Para tints, in the order they are handed out.
 *
 * One list rather than two so the seeded paras and the ones added later
 * cannot drift apart, and long enough that no two paras ever share a
 * colour — on the board a colour IS the person, so a repeat would be
 * worse than no colour at all.
 *
 * Chosen by perceptual distance: the closest pair among these plus the
 * teacher's peach is no closer than the closest pair was before the list
 * was extended, and black text clears 11:1 on every one.
 */
export const PARA_COLORS = [
  "#bfdbfe", // blue
  "#bbf7d0", // green
  "#e9d5ff", // purple
  "#fecdd3", // rose
  "#fef08a", // yellow
  "#a5f3fc", // cyan
  "#c4b5fd", // violet
  "#bef264", // lime
  "#6ee7b7", // emerald
];

/** One 15-minute block in a student's schedule. null = empty. */
export interface ScheduleCell {
  activity: string;
  service: Service | "";
  /** Who covers this block — drives the cell color. */
  staffId?: string;
  /** Student absent for this block — dark grey, counts no minutes. */
  absent?: boolean;
  /** Teacher flagged this block as needing a lesson plan — it seeds a row
   * on the Weekly Lesson Plan. */
  needsPlan?: boolean;
  /**
   * Settled, and not to be touched while the rest of the week is being
   * built. Nothing may overwrite a locked cell — not a paint stroke,
   * not an erase, not a five-day stamp, not a whole-day copy. The only
   * way through it is to unlock it.
   *
   * It is an authoring aid on the teacher's own grid: it never travels
   * to a para phone or the board, which have no use for it.
   */
  locked?: boolean;
}

/** A cell a bulk operation refused to touch, because it was locked. */
export interface LockSkip {
  day: DayKey;
  studentId: string;
  slot: number;
}

/** studentId → 30 slots (8:30–4:00) for one day. */
export type DaySchedule = Record<string, (ScheduleCell | null)[]>;

/**
 * The DEFAULT week: day-of-week → studentId → slots. Specific dates can
 * diverge via ScheduleOverrides without touching these defaults.
 */
export type MasterSchedule = Record<DayKey, DaySchedule>;

/**
 * Per-date schedule changes (para out sick, assembly day…): dateISO →
 * full day grid. Created as a copy of that weekday's default the first
 * time a date is painted; deleting the entry restores the default.
 */
export type ScheduleOverrides = Record<string, DaySchedule>;

export interface DayCell {
  text: string;
  /** Legacy per-cell style — no longer shown anywhere; kept so plans
   * saved before its removal still load. */
  style: CellStyle;
  /** Checked off (by teacher or para) once the session happened that day. */
  completed?: boolean;
}

export interface MaterialItem {
  id: string;
  text: string;
  checked: boolean;
}

export interface SessionRow {
  id: string;
  name: string;
  type: SessionType;
  status: string;
  days: Record<DayKey, DayCell>;
  /** IEP goal / objective targeted by this session. Hidden from the para view. */
  objective: string;
  materials: MaterialItem[];
  /** Step-by-step activity notes per day; one step per line. */
  steps: Record<DayKey, string>;
  notes: string;
}

export interface TimeBlock {
  id: string;
  time: string;
  rows: SessionRow[];
}

export interface WeeklyPlan {
  id: string;
  weekOf: string;
  timeBlocks: TimeBlock[];
  /** Absent students per day (student ids). */
  absences: Record<DayKey, string[]>;
  createdAt: string;
  updatedAt: string;
  /** Hidden from the Saved plans list (still in the archive section). */
  archived?: boolean;
}

/** Ordering of the Saved plans list on the home page. */
export type PlanSort = "week-asc" | "week-desc" | "modified" | "created";

/**
 * Snapshot of the week structure every new plan starts from: block times
 * plus each group's name and subject type. Content (objectives, materials,
 * daily text, notes) starts fresh each week by design.
 */
export interface DefaultWeek {
  blocks: { time: string; rows: { name: string; type: SessionType }[] }[];
  savedAt: string;
}

export const DAYS: { key: DayKey; label: string }[] = [
  { key: "mon", label: "Monday" },
  { key: "tue", label: "Tuesday" },
  { key: "wed", label: "Wednesday" },
  { key: "thu", label: "Thursday" },
  { key: "fri", label: "Friday" },
];

/** One entry in the (editable) Session Key: dropdown label + row tint. */
export interface SessionTypeDef {
  id: SessionType;
  label: string;
  color: string;
}

/** The built-in subjects; teachers rename/recolor/add via the Session Key. */
export function seedSessionTypes(): SessionTypeDef[] {
  return [
    { id: "reading", label: "Reading", color: "#bfdbfe" },
    { id: "writing", label: "Writing", color: "#e9d5ff" },
    { id: "math", label: "Math", color: "#fecdd3" },
    { id: "sel", label: "SEL", color: "#fef9c3" },
    { id: "transition", label: "Transition", color: "#ede9fe" },
    { id: "para", label: "Para", color: "#bbf7d0" },
    { id: "independent", label: "Independent", color: "#ffffff" },
  ];
}

export function emptyAbsences(): Record<DayKey, string[]> {
  return { mon: [], tue: [], wed: [], thu: [], fri: [] };
}

// ---------------------------------------------------------------------------
// Year Planner: a continuous school calendar with ordered lesson sequences.
// Lesson dates are always COMPUTED from the calendar (see lib/scheduling.ts),
// never stored — bumps, extensions, and no-class days are just array or
// calendar edits followed by a recompute.
// ---------------------------------------------------------------------------

export interface SchoolCalendar {
  termStart: string;
  termEnd: string;
  /** Which weekdays are school days (default mon–fri). */
  schoolDays: DayKey[];
  /** dateISO → reason (holiday, in-service, snow day…). */
  noSchoolDays: Record<string, string>;
  /** Rotation cycle labels, e.g. ["A","B"]. Empty = no rotation. */
  rotationLabels: string[];
  /** Last day of each grading quarter, in order (up to 4 dates). */
  quarterEnds: string[];
  /** Extended School Year (summer session) window — optional. */
  esyStart?: string;
  esyEnd?: string;
}

export interface LessonSection {
  id: string;
  name: string;
  content: string;
  visible: boolean;
}

export interface Attachment {
  id: string;
  title: string;
  /** External URL for links; empty for embedded files. */
  url: string;
  kind: "link" | "file";
  /** Small files embedded as a data URL (size-capped). */
  dataUrl?: string;
}

export interface Lesson {
  id: string;
  kind: "lesson";
  title: string;
  sections: LessonSection[];
  standards: string;
  notes: string;
  /** Unit / keyword tags; drive export scope and search. */
  tags: string[];
  attachments: Attachment[];
  /** Set = locked to this date; bumps and shifts flow around it. */
  pinnedDate?: string;
}

/** An intentionally open slot in a sequence (created by bumping forward). */
export interface GapDay {
  id: string;
  kind: "gap";
  label: string;
}

export type CourseItem = Lesson | GapDay;

/** An ordered lesson sequence for one student or a group of students. */
export interface Course {
  id: string;
  name: string;
  studentIds: string[];
  /**
   * Set when this course runs structured literacy lessons: its lessons
   * are the fourteen components rather than free sections, and this is
   * how far along the scope and sequence the group is working.
   *
   * A course IS the group — it already has the children and the meeting
   * days — so literacy is a format a course can take rather than a
   * second, parallel idea of a group.
   */
  literacy?: LitPointer;
  /** Reuses the session color coding. */
  type: SessionType;
  /** Which weekdays this group meets. */
  meetingDays: DayKey[];
  /** Lessons also flow into the ESY window (default: term only). */
  includeEsy?: boolean;
  /** Meets only on these rotation labels. Empty = every class day. */
  meetingRotation: string[];
  /** Per-course skipped dates (assembly for this group only, etc.). */
  skipDates: Record<string, string>;
  items: CourseItem[];
}

/** App-wide background: a muted preset color or an uploaded image. */
export interface AppTheme {
  preset: string;
  /** Downscaled JPEG data URL when a custom photo is used. */
  imageData?: string;
}

/** A 15-min block on a staff member's own strip. */
export type BreakKind = "lunch" | "plan";

/** day → staffId → 30 slots of lunch/plan/nothing. */
export type StaffTime = Record<DayKey, Record<string, (BreakKind | null)[]>>;

/** Teacher's own record of whether she actually got lunch/plan. */
export interface BreakLogEntry {
  lunch?: "got" | "partial" | "missed";
  plan?: "got" | "partial" | "missed";
  /** Minutes actually received when the status is "partial". */
  lunchMin?: number;
  planMin?: number;
  note: string;
}

export interface BusRoute {
  id: string;
  label: string;
  riders: string;
}

export interface SpecialSlot {
  id: string;
  label: string;
  times: string;
}

/**
 * Which special each child has on each rotation day — the grid the office
 * hands out. Rows are rotation days, columns are students, and a cell is
 * the specials that child has that day in the order they happen (a
 * 60-minute block for the little ones is often two 30-minute specials).
 */
export interface SpecialsGrid {
  /** Rotation day labels in order, e.g. ["A Day","B Day","C Day","D Day"]. */
  days: string[];
  /** day label → student id → ordered specials. */
  cells: Record<string, Record<string, string[]>>;
}

export function emptyStaffTime(): StaffTime {
  return { mon: {}, tue: {}, wed: {}, thu: {}, fri: {} };
}

export interface LessonTemplate {
  id: string;
  name: string;
  sections: { name: string; defaultContent: string; visible: boolean }[];
  standards: string;
}

