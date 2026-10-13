import { todayISO } from "../lib/days";
import { makeWord } from "../lib/literacyWords";
import {
  LIT_COMPONENTS,
  LIT_COMPONENT_LABEL,
  LIT_DEFAULTS,
  type LitPointer,
  type LitSkill,
  type LitState,
  type LitWord,
} from "../types/literacy";

/** The literacy settings that are a single stored value. */
type LitSettingKey =
  | "litPriorityOrder"
  | "litVowelFocus"
  | "litVowelCap"
  | "litPresentation";
import { DEFAULT_AWAY_RULES, type AwayRules } from "../lib/rotations";
import { parseRubricGoalId } from "../lib/rubrics";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type {
  AppTheme,
  BreakKind,
  BreakLogEntry,
  BusRoute,
  Course,
  GoalDef,
  CourseItem,
  DayCell,
  DaySchedule,
  DayKey,
  LockSkip,
  ScheduleNote,
  DefaultWeek,
  Lesson,
  LessonTemplate,
  PlanSort,
  MasterSchedule,
  MaterialItem,
  ScheduleCell,
  ScheduleOverrides,
  Service,
  SchoolCalendar,
  SessionRow,
  SessionTypeDef,
  SpecialSlot,
  SpecialsGrid,
  StaffMember,
  StaffTime,
  MissedService,
  MissedServiceKey,
  RubricResponse,
  RubricRound,
  Scenario,
  Student,
  TherapyKey,
  TimeBlock,
  WeeklyPlan,
} from "../types";
import {
  DAYS,
  MAX_PARAS,
  PARA_COLORS,
  SLOT_COUNT,
  emptyAbsences,
  emptyStaffTime,
  seedSessionTypes,
  therapyLogPatch,
  therapyOf,
} from "../types";
import {
  buildBlankPlan,
  buildDefaultPlan,
  buildPlanFromDefault,
  defaultTemplates,
  emptySteps,
  makeRow,
  uid,
} from "../lib/defaults";
import { textToMaterials } from "../lib/materials";
import { flaggedGroups, isLockOnly } from "../lib/scheduling";
import { emptySpecialsGrid } from "../lib/specials";
import { DEMO, DEMO_STORE_KEY, demoState } from "../lib/demo";
import { MORSE_SEED, seedMasterSchedule, seedStudents } from "../lib/morseSeed";
import { seedCalendar } from "../lib/calendarSeed";
import type { ParaEntry, SyncConfig } from "../lib/sync";
import { isSealed, setSyncPaused } from "../lib/sync";
import type { GoalOrder } from "../lib/goalOrder";

type RowPatch = Partial<
  Pick<
    SessionRow,
    "name" | "type" | "status" | "objective" | "materials" | "steps" | "notes"
  >
>;

/** The shape persisted to localStorage (state minus actions). */
export interface PersistedState extends LitState {
  plans: WeeklyPlan[];
  students: Student[];
  masterSchedule: MasterSchedule;
  classInfo: string;
  calendar: SchoolCalendar;
  courses: Course[];
  templates: LessonTemplate[];
  staff: StaffMember[];
  scheduleOverrides: ScheduleOverrides;
  /** Notes beside the day, per date: dateISO → notes. Dates only — a
   * note is the exception to the week, not part of it. */
  scheduleNotes: Record<string, ScheduleNote[]>;
  /** Saved test schedules ("what if" copies of the week). */
  scenarios: Scenario[];
  /** Which test schedule is being edited, or null for the real one. */
  activeScenarioId: string | null;
  /** The real schedule, held aside while a test is active. Persisted, so
   * closing the tab mid-experiment cannot lose it. */
  /**
   * The last time a test schedule was made real, so it can be undone.
   *
   * Promoting is the one action that overwrites a whole week of real
   * work. The week it replaced is kept as a scenario either way, but
   * without this the test's own name is gone and putting things back is
   * a two-step dance through a snapshot called "Replaced 16 Sep".
   */
  lastPromotion: {
    /** The scenario holding the week that was replaced. */
    snapshotId: string;
    /** What the promoted test was called, so undoing restores its name. */
    testName: string;
    at: string;
  } | null;
  parkedSchedule: {
    masterSchedule: MasterSchedule;
    staffTime: StaffTime;
    scheduleOverrides: ScheduleOverrides;
  } | null;
  syncConfig: SyncConfig | null;
  /** Cursor: created_at of the newest para entry already merged. */
  lastPulledAt: string;
  /** When the app snapshot was last backed up to the cloud (ISO). */
  lastCloudBackupAt: string;
  /** The teacher has turned cloud sync off: nothing goes to or comes
   * from the cloud from this laptop until it is turned back on. */
  syncPaused: boolean;
  /** `${roomId}:${goalOrItemId}` → fingerprint of the photos last
   * uploaded for it, so a push only re-sends pictures that changed.
   * Keying on the room id means re-issuing the link re-uploads. */
  photoSync: Record<string, string>;
  /** Staff lunch/plan blocks per weekday. */
  staffTime: StaffTime;
  /** dateISO → teacher's got/missed record for lunch and plan. */
  breakLog: Record<string, BreakLogEntry>;
  buses: BusRoute[];
  /** Which special each child has on each rotation day. */
  specialsGrid: SpecialsGrid;
  /** dateISO → rotation day label; "" = marked as having no specials. */
  specialsDayByDate: Record<string, string>;
  /** Who provides each related service, e.g. speech -> "Mrs. Kim".
   * Display only — blocks are still tagged by service. */
  serviceProviders: Partial<Record<Service, string>>;
  /** When true, paras see already-scored goals in a separate section. */
  paraHideScored: boolean;
  /**
   * Child photographs for the classroom screens, keyed by student id.
   *
   * These stay on this device. They are excluded from the export, from
   * the cloud backup, and from everything pushed to para phones or the
   * board — a face is the most identifying thing the app holds, and the
   * screens that need it are the ones running in the room.
   */
  studentPhotos: Record<string, string>;
  /** The same, for the adults. Kept apart from the children's only so
   * that "how many faces are there" can be answered per group; every
   * rule about where they may travel applies to both alike. */
  staffPhotos: Record<string, string>;
  /** dateISO → ids marked out on the attendance screen. */
  absentByDate: Record<string, string[]>;
  /** dateISO → ids who signed themselves in at morning meeting. Being
   * absent from this list is "not in yet", NOT absence — only
   * absentByDate means away, and only that reaches the rest of the app. */
  presentByDate: Record<string, string[]>;
  /** The classroom link, once the teacher has switched it on. The
   * passcode is kept so pushing more pictures does not re-ask for it; it
   * is stripped from every export and backup along with the photos. */
  classLink: {
    passcode: string;
    sentAt: string;
    count: number;
  } | null;
  /** Which morning-meeting panels are switched on. */
  meetingPanels: Record<string, boolean>;
  /** What the rotation screen treats as being out of the room. */
  awayRules: AwayRules;
  /** Today's schedule as it was last sent to the room — the same trick
   * photoSync uses, so the app can tell after a reload whether what is
   * up there is still current without fetching it back. */
  scheduleSync: string;
  /**
   * Findings marked off on the Schedule check page: finding id → the
   * date it was ticked.
   *
   * Marking off is not the same as fixing. It hides something for the
   * rest of the day's check and it comes straight back tomorrow if it is
   * still true — which is the point. A tick that outlived the problem is
   * pruned, so this never grows without bound.
   */
  checkDismissals: Record<string, string>;
  /**
   * Rubrics sent to staff who are not in this app: gen-ed teachers,
   * specials teachers, anyone who sees the child somewhere the teacher
   * does not.
   *
   * The rubric itself lives on the goal it judges; a ROUND is one send
   * of it — its own rater list, its own due date, kept afterwards so
   * October can be read against January. The answers are flat and
   * append-only because several people write them at once and a change
   * of mind is a newer row, never an edit.
   */
  rubricRounds: RubricRound[];
  rubricResponses: RubricResponse[];
  /** How the teacher's own "enter today's scores" list is ordered. */
  goalOrder: GoalOrder;
  /** How the para page orders goals. Travels with the pushed room, so a
   * change reaches phones on the next push. */
  paraGoalOrder: GoalOrder;
  /** Background theme: preset color or uploaded image. */
  appTheme: AppTheme | null;
  /** Saved-plans list ordering (remembered). */
  planSort: PlanSort;
  /** Show the weekly-info column on the Calendar. */
  weekInfoEnabled: boolean;
  /** Names of the split cells (e.g. Core word, Weekly theme). */
  weekInfoFields: string[];
  /** week's Monday ISO → values aligned to weekInfoFields. */
  weekThemes: Record<string, string[]>;
  /** "YYYY-MM" → overarching monthly theme. */
  monthThemes: Record<string, string>;
  /** ⭐ Week structure new plans start from (null = start blank). */
  defaultWeek: DefaultWeek | null;
  /** Editable Session Key: the dropdown subjects + their row colors. */
  sessionTypes: SessionTypeDef[];
}

/** Bus riders from the Morse schedule footer. */
export function seedRoomInfo(): { buses: BusRoute[] } {
  const b = (label: string, riders: string): BusRoute => ({ id: uid(), label, riders });
  return {
    buses: [
      b("Bus 10", "Devon"),
      b("Bus 20", "Finley"),
      b("Bus 30", "Blake (AM)"),
      b("Bus 40", "Jordan, Harper"),
      b("Bus 50", "Emery, Casey, Blake (PM)"),
      b("Walkers", "Quinn"),
    ],
  };
}

interface ScheduleSnapshot {
  masterSchedule: MasterSchedule;
  scheduleOverrides: ScheduleOverrides;
  staffTime: StaffTime;
}

/** The teacher first, then the paras (unchecked until you pick them). */
export function seedStaff(): StaffMember[] {
  const para = (name: string, color: string): StaffMember => ({
    id: uid(),
    name,
    color,
    active: false,
  });
  return [
    { id: "teacher", name: "Teacher", color: "#faca9c", isTeacher: true, active: true },
    // Five to start with; the rest are added as they are needed, taking
    // the next colours off the same list.
    ...PARA_COLORS.slice(0, 5).map((c, i) => para(`Para ${i + 1}`, c)),
  ];
}

export type LessonPatch = Partial<
  Pick<
    Lesson,
    "title" | "sections" | "standards" | "notes" | "tags" | "attachments"
  >
>;

interface PlanStore extends PersistedState {
  /** Snapshots for schedule undo (transient — not persisted). */
  scheduleHistory: ScheduleSnapshot[];
  /** A goal copied from one child, waiting to be pasted onto another.
   * Transient like the undo stack — a clipboard is a session thing. */
  goalClipboard: GoalDef | null;
  /** Snapshots for Year Planner undo (transient — not persisted). */
  courseHistory: Course[][];
  /** Wall-clock time of the last successful auto-pull (transient). */
  lastAutoSyncAt: string;
  setLastAutoSyncAt: (t: string) => void;
  createPlan: (weekOf: string, useSample: boolean) => string;
  deletePlan: (id: string) => void;
  duplicatePlan: (id: string) => string | null;
  updateWeekOf: (id: string, weekOf: string) => void;

  addTimeBlock: (planId: string, time: string) => void;
  /** Append a plan row from a schedule-flagged group (deduped). */
  addScheduleGroupToPlan: (planId: string, time: string, name: string) => void;
  removeTimeBlock: (planId: string, blockId: string) => void;
  updateTimeLabel: (planId: string, blockId: string, time: string) => void;

  addRow: (planId: string, blockId: string) => void;
  removeRow: (planId: string, blockId: string, rowId: string) => void;
  updateRow: (
    planId: string,
    blockId: string,
    rowId: string,
    patch: RowPatch,
  ) => void;
  updateDayCell: (
    planId: string,
    blockId: string,
    rowId: string,
    day: DayKey,
    patch: Partial<DayCell>,
  ) => void;

  updateScheduleCell: (
    day: DayKey,
    studentId: string,
    slot: number,
    cell: ScheduleCell | null,
  ) => void;
  /** Snapshot the schedule before an edit stroke (click or drag). */
  beginScheduleStroke: () => void;
  undoSchedule: () => void;
  copyGoal: (goal: GoalDef) => void;
  /** Paste the copied goal onto a child, definition and all, minus the
   * scores — a new id means the old child's data cannot follow it. */
  pasteGoal: (studentId: string) => void;
  /** Copy the real week into a new test schedule and switch to it. */
  createScenario: (name: string) => void;
  duplicateScenario: (id: string) => void;
  renameScenario: (id: string, name: string) => void;
  deleteScenario: (id: string) => void;
  /** Switch to a test schedule (or back to the real one with null). */
  enterScenario: (id: string | null) => void;
  /** Make the active test the real schedule, keeping the replaced one. */
  promoteScenario: () => void;
  /**
   * Put back the week a promotion replaced.
   *
   * Nothing is destroyed either way: the week being undone becomes a
   * test schedule under its own name again, exactly as it was before
   * the promotion.
   */
  undoPromotion: () => void;
  /**
   * Make a saved week the real one, keeping the week it replaces.
   *
   * The general form of undoing a promotion: the teacher says which
   * week, rather than the app guessing from a name. Nothing is deleted
   * — the two simply change places.
   */
  makeScenarioReal: (id: string, keepCurrentAs?: string) => void;
  /**
   * Edit one date's schedule without touching the default week. The
   * first edit copies that weekday's default into an override.
   */
  updateScheduleCellForDate: (
    date: string,
    weekday: DayKey,
    studentId: string,
    slot: number,
    cell: ScheduleCell | null,
  ) => void;
  /** Drop a date's override, restoring the default week. */
  clearScheduleOverride: (date: string) => void;
  /** Stamp one weekday's whole grid onto other weekdays of the default
   * week (every student, every block). Overwrites the target days. */
  /** Copy a whole weekday onto others — the student blocks AND that
   * day's staff lunch/plan strip, since they're one day's plan. */
  copyScheduleDay: (fromDay: DayKey, toDays: DayKey[]) => LockSkip[];
  /** Stamp one student's single block onto the same time on other
   * weekdays, leaving the rest of those days alone. */
  copyScheduleSlot: (
    fromDay: DayKey,
    studentId: string,
    slot: number,
    toDays: DayKey[],
  ) => LockSkip[];
  /**
   * Lock or unlock the run of slots around one cell — the block as the
   * teacher thinks of it, not the quarter hour they happened to click.
   * An empty cell locks on its own, because protecting a gap from
   * being filled is a thing worth doing too.
   */
  /**
   * Lock or unlock a cell. `block` takes the whole contiguous run the
   * cell belongs to, which is what the cell editor means — a teacher
   * settles "Math, 9:30 to 10:00", not one 15-minute rung. A bulk
   * selection passes `block: false`, because the rectangle the teacher
   * dragged IS the intent.
   */
  setScheduleLock: (
    day: DayKey,
    studentId: string,
    slot: number,
    on: boolean,
    opts?: { block?: boolean },
  ) => void;
  /** Copy one student's painted blocks onto other students — the whole
   * week, or a single weekday. Overwrites the targets. */
  copyStudentSchedule: (
    fromId: string,
    toIds: string[],
    day?: DayKey,
  ) => LockSkip[];
  /** Copy one day's plan text/style + steps to other days of the week. */
  copyDayContent: (
    planId: string,
    blockId: string,
    rowId: string,
    fromDay: DayKey,
    toDays: DayKey[],
  ) => void;
  updateStudent: (id: string, patch: Partial<Omit<Student, "id">>) => void;
  addStudent: (name: string) => void;
  /** Write a note onto a date — a new one, or a changed one by id. An
   * empty text removes it, because a note with nothing left in it is
   * the teacher saying they are finished with it. */
  saveScheduleNote: (date: string, note: ScheduleNote) => void;
  removeScheduleNote: (date: string, id: string) => void;
  removeStudent: (id: string) => void;
  /**
   * Delete a goal and the scores under it.
   *
   * Dropping the definition alone left `data[goalId]` behind as weight
   * nothing reads — invisible, unrecoverable through any screen, and
   * still in every backup. If the teacher said delete, the numbers go
   * too; the confirm offers the CSV first, and the JSON backup is
   * still the thing to restore a mistake from.
   */
  removeGoal: (studentId: string, goalId: string) => void;
  setStudentArchived: (id: string, archived: boolean) => void;
  /** Move a student one place earlier (-1) or later (+1). The order runs
   * through the roster cards, the schedule columns, and the para page. */
  moveStudent: (id: string, dir: -1 | 1) => void;
  /** Log/clear a missed service for a date (minutes owed; null removes). */
  addMissedService: (
    studentId: string,
    entry: Omit<MissedService, "id">,
  ) => void;
  /** The same miss logged against several children at once — a para out
   * means a whole group lost the session, not one child. */
  addMissedServiceMany: (
    studentIds: string[],
    entry: Omit<MissedService, "id">,
  ) => void;
  updateMissedService: (
    studentId: string,
    entryId: string,
    patch: Partial<Omit<MissedService, "id">>,
  ) => void;
  removeMissedService: (studentId: string, entryId: string) => void;
  /** End-of-year: wipe the roster + their schedule columns. Data kept in
   * any saved backup file only. */
  clearAllStudents: () => void;
  /** End-of-year: blank the program schedule (all cells) and per-date
   * overrides, keeping the roster. */
  resetSchedule: () => void;
  toggleAbsent: (planId: string, day: DayKey, studentId: string) => void;
  setClassInfo: (text: string) => void;
  restoreBackup: (data: PersistedState) => void;

  // --- Year Planner ---
  updateCalendar: (patch: Partial<SchoolCalendar>) => void;
  setNoSchoolDay: (date: string, reason: string | null) => void;
  importNoSchoolDays: (entries: Record<string, string>) => void;

  /** `literacy` makes it a structured literacy course: its lessons are
   *  the fourteen components, gated by the scope and sequence. */
  addCourse: (name: string, literacy?: boolean) => string;
  updateCourse: (
    id: string,
    patch: Partial<Omit<Course, "id" | "items">>,
  ) => void;
  removeCourse: (id: string) => void;

  addLesson: (courseId: string, templateId: string | null, title: string) => string;
  updateLesson: (courseId: string, lessonId: string, patch: LessonPatch) => void;
  removeItem: (courseId: string, itemId: string) => void;
  /** +n inserts n open days before the item; -n consumes gaps before it. */
  bumpItem: (courseId: string, itemId: string, n: number) => void;
  /** Insert n editable copies right after the lesson. */
  extendLesson: (courseId: string, lessonId: string, n: number) => void;
  setPinned: (courseId: string, lessonId: string, date: string | null) => void;
  setCourseSkipDate: (courseId: string, date: string, reason: string | null) => void;
  /** Append a copy of a lesson to another course (search → reuse). */
  duplicateLessonInto: (targetCourseId: string, lesson: Lesson) => void;

  beginCourseStroke: () => void;
  undoCourses: () => void;

  addTemplate: (name: string) => void;
  updateTemplate: (id: string, patch: Partial<Omit<LessonTemplate, "id">>) => void;
  removeTemplate: (id: string) => void;

  /** Record (or clear, with null) a goal data point for a date, with the
   * raw trial tally when the +/− buttons produced it. */
  setGoalValue: (
    studentId: string,
    goalId: string,
    date: string,
    value: number | null,
    trials?: { c: number; a: number },
  ) => void;
  /** Mark a therapy routine task (PT/OT/Speech) done for a date. */
  /** A note on one goal on one date — the teacher's own, written on the
   * Data Tracker the way a para writes one on their page. */
  setGoalNote: (
    studentId: string,
    goalId: string,
    date: string,
    text: string,
  ) => void;
  setRoutineDone: (
    studentId: string,
    therapy: TherapyKey,
    itemId: string,
    date: string,
    by: string,
  ) => void;
  /** Un-mark a therapy task locally (para screens that already synced may
   * still show it done for the rest of the day). */
  clearRoutineDone: (
    studentId: string,
    therapy: TherapyKey,
    itemId: string,
    date: string,
  ) => void;
  setSyncConfig: (cfg: SyncConfig | null) => void;
  setLastCloudBackupAt: (t: string) => void;
  setSyncPaused: (paused: boolean) => void;
  setPhotoSync: (m: Record<string, string>) => void;
  /** Merge pulled para entries into student data with attribution.
   * Entries by skipName (the teacher's own mirrored entries) advance
   * the cursor but are not re-merged. */
  applyParaEntries: (entries: ParaEntry[], skipName?: string) => void;

  /** Add a para (capped at MAX_PARAS besides the teacher). */
  addStaff: (name: string) => void;
  updateStaff: (id: string, patch: Partial<Omit<StaffMember, "id">>) => void;
  removeStaff: (id: string) => void;

  /** Paint a lunch/plan block on a staff member's strip. */
  setStaffTimeSlot: (
    day: DayKey,
    staffId: string,
    slot: number,
    kind: BreakKind | null,
  ) => void;
  setBreakLog: (date: string, patch: Partial<BreakLogEntry>) => void;
  setServiceProvider: (service: Service, name: string) => void;
  /** Move a para one place up (-1) or down (+1) in the roster. Drives the
   * order paras see on their own page. */
  moveStaff: (id: string, dir: -1 | 1) => void;
  setBuses: (buses: BusRoute[]) => void;
  setSpecialsDays: (days: string[]) => void;
  setSpecialsCell: (day: string, studentId: string, entries: string[]) => void;
  setSpecialsDayForDate: (date: string, day: string | null) => void;
  setParaHideScored: (on: boolean) => void;
  setStudentPhoto: (studentId: string, dataUrl: string | null) => void;
  setStaffPhoto: (staffId: string, dataUrl: string | null) => void;
  setAttendance: (date: string, studentId: string, out: boolean) => void;
  signIn: (date: string, studentId: string) => void;
  /** Adopt a whole day's attendance, as pulled from the classroom link. */
  applyAttendance: (
    date: string,
    rows: { present: string[]; away: string[] },
  ) => void;
  setClassLink: (v: PlanStore["classLink"]) => void;
  setMeetingPanel: (key: string, on: boolean) => void;
  setAwayRules: (v: AwayRules) => void;
  setScheduleSync: (v: string) => void;
  addLitWord: (text: string) => void;
  updateLitWord: (id: string, word: LitWord) => void;
  removeLitWord: (id: string) => void;
  setLitSetting: <K extends LitSettingKey>(key: K, v: LitState[K]) => void;
  /** Replace the scope and sequence wholesale (loading a published one). */
  setLitSkills: (v: LitSkill[]) => void;
  updateLitSkill: (id: string, patch: Partial<LitSkill>) => void;
  moveLitSkill: (id: string, by: number) => void;
  removeLitSkill: (id: string) => void;
  addLitSkill: (label: string) => void;
  /** The course's pointer, or a child's own when a studentId is given. */
  setLitPointer: (
    target: { courseId?: string; studentId?: string },
    v: LitPointer,
  ) => void;
  markCheckOff: (id: string, on: boolean) => void;
  /** Start a fresh check: everything ticked comes back. */
  clearCheckMarks: () => void;
  /** Forget ticks whose finding is gone — it was actually fixed. */
  pruneCheckMarks: (liveIds: string[]) => void;
  addRubricRound: (round: RubricRound) => void;
  patchRubricRound: (id: string, patch: Partial<RubricRound>) => void;
  /** Shut a round now, before its due date. */
  closeRubricRound: (id: string) => void;
  /** Open a closed round again with a new date to answer by. */
  reopenRubricRound: (id: string, due: string) => void;
  /** Drops the round and every answer given to it. */
  removeRubricRound: (id: string) => void;
  /** Record answers — the teacher's own, or a rater's arriving by sync. */
  addRubricResponses: (rows: RubricResponse[]) => void;
  setGoalOrder: (v: GoalOrder) => void;
  setParaGoalOrder: (v: GoalOrder) => void;
  setAppTheme: (t: AppTheme | null) => void;
  setPlanSort: (s: PlanSort) => void;
  setPlanArchived: (id: string, archived: boolean) => void;
  /** Snapshot a plan's blocks + group names/types as the ⭐ default week. */
  setDefaultWeekFromPlan: (planId: string) => void;
  clearDefaultWeek: () => void;
  addSessionType: () => void;
  updateSessionType: (id: string, patch: Partial<Omit<SessionTypeDef, "id">>) => void;
  removeSessionType: (id: string) => void;
  setWeekInfoEnabled: (on: boolean) => void;
  setWeekInfoFields: (fields: string[]) => void;
  setWeekTheme: (monday: string, idx: number, value: string) => void;
  setMonthTheme: (ym: string, value: string) => void;
}

/** Deep-copy a lesson with fresh ids (for extend/duplicate). */
function cloneLesson(lesson: Lesson, titleSuffix = ""): Lesson {
  return {
    ...lesson,
    id: uid(),
    title: lesson.title + titleSuffix,
    sections: lesson.sections.map((s) => ({ ...s, id: uid() })),
    attachments: lesson.attachments.map((a) => ({ ...a, id: uid() })),
    tags: [...lesson.tags],
    pinnedDate: undefined,
  };
}

function mapCourse(
  courses: Course[],
  courseId: string,
  mutate: (c: Course) => Course,
): Course[] {
  return courses.map((c) => (c.id === courseId ? mutate(c) : c));
}

/**
 * A copy of a student's slots with the locks taken off. A lock says
 * "this cell is settled"; it is placed deliberately on a cell, so it
 * does not ride along to four other days on a copy and leave the
 * teacher unlocking blocks they never locked.
 */
function unlocked(slots: (ScheduleCell | null)[]): (ScheduleCell | null)[] {
  // A cell that held nothing but a lock holds nothing once the lock is
  // off, so it goes back to empty rather than becoming a blank block.
  return slots.map((c) =>
    !c || isLockOnly(c) ? null : { ...c, locked: undefined },
  );
}

function mapPlan(
  state: PlanStore,
  planId: string,
  mutate: (p: WeeklyPlan) => WeeklyPlan,
): WeeklyPlan[] {
  return state.plans.map((p) =>
    p.id === planId ? { ...mutate(p), updatedAt: new Date().toISOString() } : p,
  );
}

function mapBlock(
  plan: WeeklyPlan,
  blockId: string,
  mutate: (b: TimeBlock) => TimeBlock,
): WeeklyPlan {
  return {
    ...plan,
    timeBlocks: plan.timeBlocks.map((b) => (b.id === blockId ? mutate(b) : b)),
  };
}

function mapRow(
  block: TimeBlock,
  rowId: string,
  mutate: (r: SessionRow) => SessionRow,
): TimeBlock {
  return {
    ...block,
    rows: block.rows.map((r) => (r.id === rowId ? mutate(r) : r)),
  };
}

/** Upgrade rows persisted before objective/materials-checklist/steps existed. */
function migrateRow(r: Record<string, unknown>): SessionRow {
  const days = { ...(r.days as SessionRow["days"]) };
  for (const d of DAYS) {
    days[d.key] = { completed: false, ...days[d.key] };
  }
  const materials: MaterialItem[] = Array.isArray(r.materials)
    ? (r.materials as MaterialItem[])
    : textToMaterials(String(r.materials ?? ""), []).filter(
        (m) => m.text.trim() !== "",
      );
  return {
    ...(r as unknown as SessionRow),
    days,
    objective: typeof r.objective === "string" ? r.objective : "",
    materials,
    steps: { ...emptySteps(), ...(r.steps as Record<DayKey, string> | undefined) },
  };
}

/**
 * Fold a pre-v15 `missedServices` map into the `missedLog` list.
 *
 * Runs from two places: the persist migration, and restoreBackup — a
 * teacher importing last year's export file would otherwise open it to
 * an empty log, since that file predates the list.
 */
function foldMissedServices(students: Student[]): Student[] {
  return students.map((st) => {
    if (!st.missedServices) return st;
    const rows: MissedService[] = [];
    for (const date of Object.keys(st.missedServices).sort())
      for (const [service, minutes] of Object.entries(st.missedServices[date]))
        if (minutes != null)
          rows.push({
            id: uid(),
            date,
            service: service as MissedServiceKey,
            minutes,
          });
    const { missedServices: _old, ...rest } = st;
    return { ...rest, missedLog: [...(st.missedLog ?? []), ...rows] };
  });
}

/** Structured copy — schedules are plain data all the way down. */
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/**
 * Write the live grid back into whichever test schedule is open, so
 * switching away, promoting, or deleting never loses the edits made
 * since it was opened. A no-op when the real schedule is live.
 */
function saveActive(state: PlanStore): Partial<PlanStore> {
  if (!state.activeScenarioId) return {};
  return {
    scenarios: state.scenarios.map((x) =>
      x.id === state.activeScenarioId
        ? {
            ...x,
            masterSchedule: clone(state.masterSchedule),
            staffTime: clone(state.staffTime),
          }
        : x,
    ),
  };
}

/**
 * Which promotion, if any, can still be undone.
 *
 * Normally this is the mark `promoteScenario` leaves. The fallback finds
 * the newest "Replaced …" snapshot instead, which is what a promotion
 * made before the mark existed left behind — without it, the one teacher
 * who needed this first could not use it.
 */
export function promotionToUndo(
  state: Pick<PlanStore, "lastPromotion" | "scenarios">,
): { snapshotId: string; testName: string; at: string } | null {
  const mark = state.lastPromotion;
  if (mark && state.scenarios.some((x) => x.id === mark.snapshotId))
    return mark;
  if (mark) return null; // its snapshot was deleted — nothing to put back
  const orphan = state.scenarios
    .filter((x) => /^Replaced\b/.test(x.name))
    .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""))[0];
  return orphan
    ? {
        snapshotId: orphan.id,
        testName: "Test schedule",
        at: orphan.createdAt ?? "",
      }
    : null;
}

export const usePlanStore = create<PlanStore>()(
  persist(
    (set) => ({
      plans: [],
      specialsGrid: emptySpecialsGrid(),
      specialsDayByDate: {},
      students: seedStudents(),
      masterSchedule: seedMasterSchedule(),
      classInfo: MORSE_SEED.classInfo,
      calendar: seedCalendar(),
      courses: [],
      templates: defaultTemplates(),
      staff: seedStaff(),
      scheduleOverrides: {},
      scheduleNotes: {},
      scenarios: [],
      activeScenarioId: null,
      parkedSchedule: null,
      lastPromotion: null,
      syncConfig: null,
      lastPulledAt: "",
      lastCloudBackupAt: "",
      syncPaused: false,
      photoSync: {},
      lastAutoSyncAt: "",
      staffTime: emptyStaffTime(),
      breakLog: {},
      ...seedRoomInfo(),
      serviceProviders: {},
      studentPhotos: {},
      staffPhotos: {},
      absentByDate: {},
      presentByDate: {},
      classLink: null,
      meetingPanels: { attendance: true, today: true },
      awayRules: DEFAULT_AWAY_RULES,
      scheduleSync: "",
      checkDismissals: {},
      rubricRounds: [],
      rubricResponses: [],
      ...LIT_DEFAULTS,
      // A ?demo=1 link replaces the whole classroom with invented people.
      // This spread goes LAST so anything the demo sets actually wins —
      // a default written below it silently discards the fixture.
      ...(DEMO ? demoState() : {}),
      paraHideScored: true,
      goalOrder: "entered",
      // What the para page has always done, kept as the default so the
      // setting arriving changes nothing until it is touched.
      paraGoalOrder: "leastRecent",
      appTheme: null,
      planSort: "week-asc" as PlanSort,
      weekInfoEnabled: false,
      weekInfoFields: ["Core word", "Weekly theme"],
      weekThemes: {},
      monthThemes: {},
      defaultWeek: null,
      sessionTypes: seedSessionTypes(),
      scheduleHistory: [],
      courseHistory: [],
      goalClipboard: null,

      createPlan: (weekOf, useSample) => {
        let id = "";
        set((state) => {
          const plan = useSample
            ? buildDefaultPlan(weekOf)
            : state.defaultWeek
              ? buildPlanFromDefault(weekOf, state.defaultWeek)
              : buildBlankPlan(weekOf);
          // Auto-seed rows for schedule blocks flagged "needs a plan",
          // skipping any the base plan already covers (time + name).
          const groups = flaggedGroups(
            state.masterSchedule,
            state.students,
            MORSE_SEED.slotTimes,
          );
          const has = (time: string, name: string) =>
            plan.timeBlocks.some(
              (b) => b.time === time && b.rows.some((r) => r.name === name),
            );
          for (const g of groups) {
            if (has(g.time, g.activity)) continue;
            plan.timeBlocks.push({
              id: uid(),
              time: g.time,
              rows: [makeRow(g.activity, "independent")],
            });
          }
          plan.timeBlocks.sort((a, b) => (a.time < b.time ? -1 : 1));
          id = plan.id;
          return { plans: [plan, ...state.plans] };
        });
        return id;
      },

      addScheduleGroupToPlan: (planId, time, name) =>
        set((state) => ({
          plans: mapPlan(state, planId, (p) =>
            p.timeBlocks.some(
              (b) => b.time === time && b.rows.some((r) => r.name === name),
            )
              ? p
              : {
                  ...p,
                  timeBlocks: [
                    ...p.timeBlocks,
                    { id: uid(), time, rows: [makeRow(name, "independent")] },
                  ].sort((a, b) => (a.time < b.time ? -1 : 1)),
                },
          ),
        })),

      deletePlan: (id) =>
        set((state) => ({ plans: state.plans.filter((p) => p.id !== id) })),

      duplicatePlan: (id) => {
        let newId: string | null = null;
        set((state) => {
          const original = state.plans.find((p) => p.id === id);
          if (!original) return state;
          newId = uid();
          const copy: WeeklyPlan = {
            ...original,
            id: newId,
            weekOf: original.weekOf,
            absences: emptyAbsences(),
            timeBlocks: original.timeBlocks.map((b) => ({
              ...b,
              id: uid(),
              rows: b.rows.map((r) => ({
                ...r,
                id: uid(),
                days: { ...r.days },
                materials: r.materials.map((m) => ({ ...m, id: uid() })),
                steps: { ...r.steps },
              })),
            })),
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
          return { plans: [copy, ...state.plans] };
        });
        return newId;
      },

      updateWeekOf: (id, weekOf) =>
        set((state) => ({
          plans: mapPlan(state, id, (p) => ({ ...p, weekOf })),
        })),

      addTimeBlock: (planId, time) =>
        set((state) => ({
          plans: mapPlan(state, planId, (p) => ({
            ...p,
            timeBlocks: [
              ...p.timeBlocks,
              { id: uid(), time, rows: [makeRow("", "independent")] },
            ],
          })),
        })),

      removeTimeBlock: (planId, blockId) =>
        set((state) => ({
          plans: mapPlan(state, planId, (p) => ({
            ...p,
            timeBlocks: p.timeBlocks.filter((b) => b.id !== blockId),
          })),
        })),

      updateTimeLabel: (planId, blockId, time) =>
        set((state) => ({
          plans: mapPlan(state, planId, (p) =>
            mapBlock(p, blockId, (b) => ({ ...b, time })),
          ),
        })),

      addRow: (planId, blockId) =>
        set((state) => ({
          plans: mapPlan(state, planId, (p) =>
            mapBlock(p, blockId, (b) => ({
              ...b,
              rows: [...b.rows, makeRow("", "independent")],
            })),
          ),
        })),

      removeRow: (planId, blockId, rowId) =>
        set((state) => ({
          plans: mapPlan(state, planId, (p) =>
            mapBlock(p, blockId, (b) => ({
              ...b,
              rows: b.rows.filter((r) => r.id !== rowId),
            })),
          ),
        })),

      updateRow: (planId, blockId, rowId, patch) =>
        set((state) => ({
          plans: mapPlan(state, planId, (p) =>
            mapBlock(p, blockId, (b) =>
              mapRow(b, rowId, (r) => ({ ...r, ...patch })),
            ),
          ),
        })),

      updateDayCell: (planId, blockId, rowId, day, patch) =>
        set((state) => ({
          plans: mapPlan(state, planId, (p) =>
            mapBlock(p, blockId, (b) =>
              mapRow(b, rowId, (r) => ({
                ...r,
                days: { ...r.days, [day]: { ...r.days[day], ...patch } },
              })),
            ),
          ),
        })),

      updateScheduleCell: (day, studentId, slot, cell) =>
        set((state) => {
          const daySched = { ...state.masterSchedule[day] };
          const slots = [...(daySched[studentId] ?? Array(SLOT_COUNT).fill(null))];
          // A locked cell is refused here rather than at each caller,
          // so the paint tools, the erase, the editor and every bulk
          // apply are all covered by the one rule. Unlocking is the
          // only way through, and that has its own action.
          if (slots[slot]?.locked) return state;
          slots[slot] = cell;
          daySched[studentId] = slots;
          return {
            masterSchedule: { ...state.masterSchedule, [day]: daySched },
          };
        }),

      beginScheduleStroke: () =>
        set((state) => ({
          scheduleHistory: [
            ...state.scheduleHistory.slice(-49),
            {
              masterSchedule: state.masterSchedule,
              scheduleOverrides: state.scheduleOverrides,
              staffTime: state.staffTime,
            },
          ],
        })),

      copyGoal: (goal) => set({ goalClipboard: { ...goal } }),

      pasteGoal: (studentId) =>
        set((state) => {
          const clip = state.goalClipboard;
          if (!clip) return state;
          return {
            students: state.students.map((st) => {
              if (st.id !== studentId) return st;
              // Everything the goal IS travels: how it is scored, the
              // directions, the video, the example photos. What it has
              // COLLECTED does not — a fresh id means the source child's
              // scores, tallies and notes cannot follow, because all of
              // those are keyed by goal id.
              const { pausedUntil: _paused, ...def } = clip;
              // Same label on the same child would be unreadable on the
              // para page; onto a different child it should read exactly
              // as it did on the first.
              const clash = st.goals.some((g) => g.label === clip.label);
              return {
                ...st,
                goals: [
                  ...st.goals,
                  {
                    ...def,
                    id: uid(),
                    label: clash ? `${clip.label} (copy)` : clip.label,
                  },
                ],
              };
            }),
          };
        }),

      createScenario: (name) =>
        set((state) => {
          // Always a copy of the REAL week, even when another test is
          // already open — "new test" means a fresh take on reality, not
          // a fork of whatever is on screen. (Fork is duplicateScenario.)
          const real = state.parkedSchedule ?? {
            masterSchedule: state.masterSchedule,
            staffTime: state.staffTime,
            scheduleOverrides: state.scheduleOverrides,
          };
          const scenario: Scenario = {
            id: uid(),
            name: name.trim() || "Test schedule",
            createdAt: new Date().toISOString(),
            masterSchedule: clone(real.masterSchedule),
            staffTime: clone(real.staffTime),
          };
          return {
            ...saveActive(state),
            scenarios: [...state.scenarios, scenario],
            activeScenarioId: scenario.id,
            parkedSchedule: real,
            masterSchedule: clone(scenario.masterSchedule),
            staffTime: clone(scenario.staffTime),
            // A test week is master-only: per-date overrides are history
            // belonging to the real schedule, parked with it.
            scheduleOverrides: {},
            // Undo must not reach back across the switch and drop a real
            // schedule into a test, or the reverse.
            scheduleHistory: [],
          };
        }),

      duplicateScenario: (id) =>
        set((state) => {
          const from = state.scenarios.find((x) => x.id === id);
          if (!from) return state;
          const copy: Scenario = {
            ...clone(from),
            id: uid(),
            name: `${from.name} (copy)`,
            createdAt: new Date().toISOString(),
          };
          return { scenarios: [...state.scenarios, copy] };
        }),

      renameScenario: (id, name) =>
        set((state) => ({
          scenarios: state.scenarios.map((x) =>
            x.id === id ? { ...x, name: name.trim() || x.name } : x,
          ),
        })),

      deleteScenario: (id) =>
        set((state) => {
          const rest = state.scenarios.filter((x) => x.id !== id);
          // Deleting the open one drops you back to the real schedule
          // rather than leaving the app pointed at nothing.
          if (state.activeScenarioId !== id) return { scenarios: rest };
          const real = state.parkedSchedule;
          return {
            scenarios: rest,
            activeScenarioId: null,
            parkedSchedule: null,
            scheduleHistory: [],
            ...(real ?? {}),
          };
        }),

      enterScenario: (id) =>
        set((state) => {
          if (id === state.activeScenarioId) return state;
          const saved = saveActive(state);
          const scenarios = saved.scenarios ?? state.scenarios;
          const real = state.parkedSchedule ?? {
            masterSchedule: state.masterSchedule,
            staffTime: state.staffTime,
            scheduleOverrides: state.scheduleOverrides,
          };
          if (id === null)
            return {
              scenarios,
              activeScenarioId: null,
              parkedSchedule: null,
              scheduleHistory: [],
              ...real,
            };
          const next = scenarios.find((x) => x.id === id);
          if (!next) return state;
          return {
            scenarios,
            activeScenarioId: id,
            parkedSchedule: real,
            masterSchedule: clone(next.masterSchedule),
            staffTime: clone(next.staffTime),
            scheduleOverrides: {},
            scheduleHistory: [],
          };
        }),

      makeScenarioReal: (id, keepCurrentAs) =>
        set((state) => {
          const chosen = state.scenarios.find((x) => x.id === id);
          if (!chosen) return state;
          // Whatever is real at this moment — which, inside a test, is
          // the test — is kept, so this can never lose a week.
          const nowReal = state.parkedSchedule ?? {
            masterSchedule: state.masterSchedule,
            staffTime: state.staffTime,
            scheduleOverrides: state.scheduleOverrides,
          };
          const kept: Scenario = {
            id: uid(),
            name:
              keepCurrentAs ??
              `Replaced ${new Date().toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
              })}`,
            createdAt: new Date().toISOString(),
            masterSchedule: clone(nowReal.masterSchedule),
            staffTime: clone(nowReal.staffTime),
          };
          return {
            masterSchedule: clone(chosen.masterSchedule),
            staffTime: clone(chosen.staffTime),
            scenarios: [
              ...state.scenarios.filter((x) => x.id !== id),
              kept,
            ],
            activeScenarioId: null,
            parkedSchedule: null,
            scheduleHistory: [],
            lastPromotion: null,
            // Per-date overrides record days that actually happened, so
            // they stay with the real schedule whichever week that is.
            scheduleOverrides: nowReal.scheduleOverrides,
            // The room is holding the old week; re-send on the next tick
            // rather than leaving the board on a schedule that is no
            // longer the real one.
            scheduleSync: "",
          };
        }),

      undoPromotion: () => {
        const state = usePlanStore.getState();
        const mark = promotionToUndo(state);
        if (!mark) return;
        state.makeScenarioReal(mark.snapshotId, mark.testName);
      },

      promoteScenario: () =>
        set((state) => {
          const active = state.activeScenarioId;
          const real = state.parkedSchedule;
          if (!active || !real) return state;
          const promoted = state.scenarios.find((x) => x.id === active);
          // The week being replaced is kept as a test of its own — this
          // is the one action that overwrites real work, so it gets an
          // undo that survives a reload.
          const snapshot: Scenario = {
            id: uid(),
            name: `Replaced ${new Date().toLocaleDateString(undefined, {
              month: "short",
              day: "numeric",
            })}`,
            createdAt: new Date().toISOString(),
            masterSchedule: clone(real.masterSchedule),
            staffTime: clone(real.staffTime),
          };
          return {
            // The promoted test IS the schedule now, so it stops being a
            // test; the week it replaced takes its place in the list.
            scenarios: [
              ...state.scenarios.filter((x) => x.id !== active),
              snapshot,
            ],
            activeScenarioId: null,
            parkedSchedule: null,
            scheduleHistory: [],
            lastPromotion: {
              snapshotId: snapshot.id,
              testName: promoted?.name ?? "Test schedule",
              at: new Date().toISOString(),
            },
            // masterSchedule and staffTime are already the test's.
            // Per-date overrides come back from the real schedule: they
            // record days that actually happened.
            scheduleOverrides: real.scheduleOverrides,
          };
        }),

      undoSchedule: () =>
        set((state) => {
          const prev = state.scheduleHistory[state.scheduleHistory.length - 1];
          if (!prev) return state;
          return {
            masterSchedule: prev.masterSchedule,
            scheduleOverrides: prev.scheduleOverrides,
            staffTime: prev.staffTime,
            scheduleHistory: state.scheduleHistory.slice(0, -1),
          };
        }),

      updateScheduleCellForDate: (date, weekday, studentId, slot, cell) =>
        set((state) => {
          const existing = state.scheduleOverrides[date];
          // A lock belongs to the DEFAULT week and does not follow it
          // onto a date. A specific date records a day that actually
          // happened — a fire drill, a field trip, somebody out — and
          // the whole point of recording it is that it did not go the
          // way the settled week says. So the override is seeded
          // lock-free and nothing here refuses a locked cell.
          const base: Record<string, (ScheduleCell | null)[]> = existing
            ? { ...existing }
            : Object.fromEntries(
                Object.entries(state.masterSchedule[weekday] ?? {}).map(
                  ([sid, slots]) => [sid, unlocked(slots)],
                ),
              );
          const slots = [...(base[studentId] ?? Array(SLOT_COUNT).fill(null))];
          slots[slot] = cell;
          base[studentId] = slots;
          return {
            scheduleOverrides: { ...state.scheduleOverrides, [date]: base },
          };
        }),

      clearScheduleOverride: (date) =>
        set((state) => {
          const { [date]: _dropped, ...rest } = state.scheduleOverrides;
          return { scheduleOverrides: rest };
        }),

      copyStudentSchedule: (fromId, toIds, day) => {
        const skipped: LockSkip[] = [];
        set((state) => {
          const days = day ? [day] : DAYS.map((d) => d.key);
          const masterSchedule = { ...state.masterSchedule };
          for (const d of days) {
            const daySched = { ...(masterSchedule[d] ?? {}) };
            const source = daySched[fromId] ?? Array(SLOT_COUNT).fill(null);
            for (const to of toIds) {
              if (to === fromId) continue;
              const old = daySched[to] ?? [];
              daySched[to] = unlocked(source).map((cell, i) => {
                if (!old[i]?.locked) return cell;
                skipped.push({ day: d, studentId: to, slot: i });
                return { ...old[i]! };
              });
            }
            masterSchedule[d] = daySched;
          }
          return { masterSchedule };
        });
        return skipped;
      },

      // Both copies report what they refused to touch. A stamp that
      // quietly did less than it was asked to is how a schedule ends up
      // not matching what the teacher believes it says.
      copyScheduleDay: (fromDay, toDays) => {
        const skipped: LockSkip[] = [];
        set((state) => {
          const source = state.masterSchedule[fromDay] ?? {};
          const lunches = state.staffTime[fromDay] ?? {};
          const masterSchedule = { ...state.masterSchedule };
          const staffTime = { ...state.staffTime };
          for (const d of toDays) {
            if (d === fromDay) continue;
            const old = masterSchedule[d] ?? {};
            const next: DaySchedule = Object.fromEntries(
              Object.entries(source).map(([sid, slots]) => [
                sid,
                unlocked(slots),
              ]),
            );
            // A whole-day copy replaces the day — except where the
            // teacher said otherwise. The lock is the point.
            for (const [sid, slots] of Object.entries(old)) {
              slots.forEach((cell, i) => {
                if (!cell?.locked) return;
                const row = [
                  ...(next[sid] ?? Array(SLOT_COUNT).fill(null)),
                ];
                row[i] = { ...cell };
                next[sid] = row;
                skipped.push({ day: d, studentId: sid, slot: i });
              });
            }
            masterSchedule[d] = next;
            staffTime[d] = JSON.parse(JSON.stringify(lunches));
          }
          return { masterSchedule, staffTime };
        });
        return skipped;
      },

      copyScheduleSlot: (fromDay, studentId, slot, toDays) => {
        const skipped: LockSkip[] = [];
        set((state) => {
          const cell = state.masterSchedule[fromDay]?.[studentId]?.[slot] ?? null;
          const masterSchedule = { ...state.masterSchedule };
          for (const d of toDays) {
            if (d === fromDay) continue;
            const daySched = { ...(masterSchedule[d] ?? {}) };
            const slots = [
              ...(daySched[studentId] ?? Array(SLOT_COUNT).fill(null)),
            ];
            if (slots[slot]?.locked) {
              skipped.push({ day: d, studentId, slot });
              continue;
            }
            slots[slot] = cell ? { ...cell, locked: undefined } : null;
            daySched[studentId] = slots;
            masterSchedule[d] = daySched;
          }
          return { masterSchedule };
        });
        return skipped;
      },

      setScheduleLock: (day, studentId, slot, on, opts) =>
        set((state) => {
          // Only the default week carries locks, so there is one book.
          const book = { ...state.masterSchedule };
          const daySched = { ...(book[day] ?? {}) };
          const slots = [
            ...(daySched[studentId] ?? Array(SLOT_COUNT).fill(null)),
          ];
          const here = slots[slot];
          if (!!here?.locked === on) return {};
          // The run the teacher means: everything either side that is
          // the same block. An empty cell is a run of one.
          const same = (c: ScheduleCell | null) =>
            !!c &&
            !!here &&
            c.activity === here.activity &&
            (c.staffId ?? "") === (here.staffId ?? "") &&
            c.service === here.service &&
            !!c.absent === !!here.absent;
          let from = slot;
          let to = slot;
          if (here && opts?.block !== false) {
            while (from > 0 && same(slots[from - 1])) from--;
            while (to < slots.length - 1 && same(slots[to + 1])) to++;
          }
          for (let i = from; i <= to; i++) {
            const c = slots[i];
            if (c) {
              const next = { ...c, locked: on || undefined };
              // Unlocking the placeholder a lock on an empty slot left
              // behind puts the slot back to empty, rather than leaving
              // a blank cell object for every other reader to skip.
              slots[i] =
                !on && !next.activity && !next.staffId && !next.service
                  ? null
                  : next;
            } else if (on) {
              slots[i] = { activity: "", service: "", locked: true };
            }
          }
          daySched[studentId] = slots;
          book[day] = daySched;
          return { masterSchedule: book };
        }),

      copyDayContent: (planId, blockId, rowId, fromDay, toDays) =>
        set((state) => ({
          plans: mapPlan(state, planId, (p) =>
            mapBlock(p, blockId, (b) =>
              mapRow(b, rowId, (r) => {
                const days = { ...r.days };
                const steps = { ...r.steps };
                for (const d of toDays) {
                  if (d === fromDay) continue;
                  days[d] = { ...r.days[fromDay], completed: false };
                  steps[d] = r.steps[fromDay];
                }
                return { ...r, days, steps };
              }),
            ),
          ),
        })),

      updateStudent: (id, patch) =>
        set((state) => ({
          students: state.students.map((s) =>
            s.id === id ? { ...s, ...patch } : s,
          ),
        })),

      addStudent: (name) =>
        set((state) => ({
          students: [
            ...state.students,
            {
              id: uid(),
              name,
              fullName: name,
              targets: {
                sped: 0,
                genEd: 0,
                genEdNS: 0,
                speech: 0,
                ot: 0,
                pt: 0,
                extra: 0,
              },
              goals: [],
              data: {},
            },
          ],
        })),

      setGoalValue: (studentId, goalId, date, value, trials) =>
        set((state) => ({
          students: state.students.map((st) => {
            if (st.id !== studentId) return st;
            const goalData = { ...(st.data?.[goalId] ?? {}) };
            const by = { ...(st.dataBy?.[goalId] ?? {}) };
            const tr = { ...(st.dataTrials?.[goalId] ?? {}) };
            const notes = { ...(st.dataNotes?.[goalId] ?? {}) };
            if (value === null) {
              delete goalData[date];
              delete tr[date];
              delete notes[date]; // clearing the point clears its context
            } else {
              goalData[date] = value;
              if (trials) tr[date] = trials;
              else delete tr[date];
            }
            delete by[date]; // teacher edit clears para attribution
            return {
              ...st,
              data: { ...st.data, [goalId]: goalData },
              dataBy: { ...st.dataBy, [goalId]: by },
              dataTrials: { ...st.dataTrials, [goalId]: tr },
              dataNotes: { ...st.dataNotes, [goalId]: notes },
            };
          }),
        })),

      // A note can exist without a score. "Refused, nothing to record"
      // is worth keeping, and losing it because there is no number
      // beside it would be the opposite of the point.
      setGoalNote: (studentId, goalId, date, text) =>
        set((state) => ({
          students: state.students.map((st) => {
            if (st.id !== studentId) return st;
            const notes = { ...(st.dataNotes?.[goalId] ?? {}) };
            const clean = text.trim();
            if (clean) notes[date] = clean;
            else delete notes[date];
            return { ...st, dataNotes: { ...st.dataNotes, [goalId]: notes } };
          }),
        })),

      setRoutineDone: (studentId, therapy, itemId, date, by) =>
        set((state) => ({
          students: state.students.map((st) => {
            if (st.id !== studentId) return st;
            const base = therapyOf(st, therapy).log ?? {};
            const item = { ...(base[itemId] ?? {}) };
            item[date] = { by, at: new Date().toISOString() };
            return {
              ...st,
              ...therapyLogPatch(therapy, { ...base, [itemId]: item }),
            };
          }),
        })),

      clearRoutineDone: (studentId, therapy, itemId, date) =>
        set((state) => ({
          students: state.students.map((st) => {
            if (st.id !== studentId) return st;
            const base = therapyOf(st, therapy).log ?? {};
            const item = { ...(base[itemId] ?? {}) };
            delete item[date];
            return {
              ...st,
              ...therapyLogPatch(therapy, { ...base, [itemId]: item }),
            };
          }),
        })),

      setSyncConfig: (cfg) => set({ syncConfig: cfg }),
      setLastCloudBackupAt: (t) => set({ lastCloudBackupAt: t }),
      setSyncPaused: (paused) => set({ syncPaused: paused }),
      setPhotoSync: (m) => set({ photoSync: m }),
      setLastAutoSyncAt: (t) => set({ lastAutoSyncAt: t }),

      applyParaEntries: (entries, skipName) =>
        set((state) => {
          if (entries.length === 0) return state;
          let students = state.students;
          let newest = state.lastPulledAt;
          const rubric: RubricResponse[] = [];
          for (const e of entries) {
            if (e.created_at && e.created_at > newest) newest = e.created_at;
            if (skipName && e.para_name === skipName) continue;
            // Rubric answers travel as goal_id
            // "rubric:<roundId>:<goalId>:<categoryId>" — they are not
            // scores and must never reach `student.data`, so they are
            // taken out of the stream here.
            const rub = parseRubricGoalId(e.goal_id);
            if (rub) {
              rubric.push({
                roundId: rub.roundId,
                studentId: e.student_id,
                goalId: rub.goalId,
                categoryId: rub.categoryId,
                rater: e.para_name,
                value: e.value,
                at: e.created_at ?? new Date().toISOString(),
                comment: e.note?.trim() || undefined,
              });
              continue;
            }
            // Routine check-offs travel as goal_id "<therapy>:<itemId>"
            // (pt/ot/slp) → the matching therapy log.
            const routine = /^(pt|ot|slp):(.+)$/.exec(e.goal_id);
            if (routine) {
              const therapy = routine[1] as TherapyKey;
              const itemId = routine[2];
              students = students.map((st) => {
                if (st.id !== e.student_id) return st;
                const items = therapyOf(st, therapy).items ?? [];
                if (!items.some((p) => p.id === itemId)) return st;
                const base = therapyOf(st, therapy).log ?? {};
                const item = { ...(base[itemId] ?? {}) };
                item[e.date] = { by: e.para_name, at: e.created_at };
                return {
                  ...st,
                  ...therapyLogPatch(therapy, { ...base, [itemId]: item }),
                };
              });
              continue;
            }
            students = students.map((st) => {
              if (st.id !== e.student_id) return st;
              const goal = st.goals.find((g) => g.id === e.goal_id);
              if (!goal) return st;
              const value = Math.max(0, Math.min(goal.max, e.value));
              const trials = { ...(st.dataTrials?.[e.goal_id] ?? {}) };
              if (e.correct != null && e.attempts != null && e.attempts > 0)
                trials[e.date] = { c: e.correct, a: e.attempts };
              else delete trials[e.date]; // typed score replaces old tally
              const notes = { ...(st.dataNotes?.[e.goal_id] ?? {}) };
              if (e.note?.trim()) notes[e.date] = e.note.trim();
              return {
                ...st,
                data: {
                  ...st.data,
                  [e.goal_id]: { ...(st.data?.[e.goal_id] ?? {}), [e.date]: value },
                },
                dataBy: {
                  ...st.dataBy,
                  [e.goal_id]: {
                    ...(st.dataBy?.[e.goal_id] ?? {}),
                    [e.date]: e.para_name,
                  },
                },
                dataTrials: { ...st.dataTrials, [e.goal_id]: trials },
                dataNotes: { ...st.dataNotes, [e.goal_id]: notes },
              };
            });
          }
          const seen = new Set(
            state.rubricResponses.map(
              (r) =>
                `${r.roundId}|${r.studentId}|${r.goalId}|${r.categoryId}|${r.rater}|${r.at}`,
            ),
          );
          const fresh = rubric.filter(
            (r) =>
              !seen.has(
                `${r.roundId}|${r.studentId}|${r.goalId}|${r.categoryId}|${r.rater}|${r.at}`,
              ),
          );
          return {
            students,
            lastPulledAt: newest,
            ...(fresh.length
              ? { rubricResponses: [...state.rubricResponses, ...fresh] }
              : {}),
          };
        }),

      saveScheduleNote: (date, note) =>
        set((state) => {
          const list = state.scheduleNotes[date] ?? [];
          const text = note.text.trim();
          const kept = list.filter((n) => n.id !== note.id);
          const next = text
            ? [...kept, { ...note, text }].sort((a, b) => a.from - b.from)
            : kept;
          if (!next.length) {
            const { [date]: _gone, ...rest } = state.scheduleNotes;
            return { scheduleNotes: rest };
          }
          return { scheduleNotes: { ...state.scheduleNotes, [date]: next } };
        }),

      removeScheduleNote: (date, id) =>
        set((state) => {
          const next = (state.scheduleNotes[date] ?? []).filter(
            (n) => n.id !== id,
          );
          if (!next.length) {
            const { [date]: _gone, ...rest } = state.scheduleNotes;
            return { scheduleNotes: rest };
          }
          return { scheduleNotes: { ...state.scheduleNotes, [date]: next } };
        }),

      removeGoal: (studentId, goalId) =>
        set((state) => ({
          students: state.students.map((st) => {
            if (st.id !== studentId) return st;
            const drop = <T,>(m: Record<string, T> | undefined) => {
              if (!m || !(goalId in m)) return m;
              const { [goalId]: _gone, ...rest } = m;
              return rest;
            };
            return {
              ...st,
              goals: st.goals.filter((g) => g.id !== goalId),
              data: drop(st.data) ?? {},
              dataBy: drop(st.dataBy),
              dataTrials: drop(st.dataTrials),
              dataNotes: drop(st.dataNotes),
            };
          }),
          // The colleagues' rubric answers go with it. A round is a
          // historical send and is left alone, but an answer about a
          // goal that no longer exists is read by nothing and would
          // quietly outlive the thing it was an opinion about.
          rubricResponses: state.rubricResponses.filter(
            (r) => !(r.studentId === studentId && r.goalId === goalId),
          ),
        })),

      removeStudent: (id) =>
        set((state) => {
          const masterSchedule = { ...state.masterSchedule };
          for (const d of DAYS) {
            const { [id]: _removed, ...rest } = masterSchedule[d.key];
            masterSchedule[d.key] = rest;
          }
          return {
            students: state.students.filter((s) => s.id !== id),
            masterSchedule,
          };
        }),

      moveStudent: (id, dir) =>
        set((state) => {
          const list = [...state.students];
          const from = list.findIndex((s) => s.id === id);
          if (from < 0) return state;
          // Step over archived students so one click always moves the
          // card a visible place.
          let to = from + dir;
          while (list[to]?.archived) to += dir;
          if (to < 0 || to >= list.length) return state;
          [list[from], list[to]] = [list[to], list[from]];
          return { students: list };
        }),

      setStudentArchived: (id, archived) =>
        set((state) => ({
          students: state.students.map((s) =>
            s.id === id ? { ...s, archived } : s,
          ),
        })),

      addMissedService: (studentId, entry) =>
        set((state) => ({
          students: state.students.map((st) =>
            st.id === studentId
              ? {
                  ...st,
                  missedLog: [
                    ...(st.missedLog ?? []),
                    {
                      ...entry,
                      id: uid(),
                      minutes: Math.max(0, entry.minutes),
                    },
                  ],
                }
              : st,
          ),
        })),

      addMissedServiceMany: (studentIds, entry) =>
        set((state) => {
          const ids = new Set(studentIds);
          if (ids.size === 0) return state;
          return {
            students: state.students.map((st) =>
              ids.has(st.id)
                ? {
                    ...st,
                    missedLog: [
                      ...(st.missedLog ?? []),
                      // Its own id per child: they are separate records
                      // that can be edited or removed one at a time.
                      { ...entry, id: uid(), minutes: Math.max(0, entry.minutes) },
                    ],
                  }
                : st,
            ),
          };
        }),

      updateMissedService: (studentId, entryId, patch) =>
        set((state) => ({
          students: state.students.map((st) =>
            st.id === studentId
              ? {
                  ...st,
                  missedLog: (st.missedLog ?? []).map((m) =>
                    m.id === entryId
                      ? {
                          ...m,
                          ...patch,
                          minutes:
                            patch.minutes === undefined
                              ? m.minutes
                              : Math.max(0, patch.minutes),
                        }
                      : m,
                  ),
                }
              : st,
          ),
        })),

      removeMissedService: (studentId, entryId) =>
        set((state) => ({
          students: state.students.map((st) =>
            st.id === studentId
              ? {
                  ...st,
                  missedLog: (st.missedLog ?? []).filter(
                    (m) => m.id !== entryId,
                  ),
                }
              : st,
          ),
        })),

      clearAllStudents: () =>
        set(() => {
          const masterSchedule = {} as MasterSchedule;
          for (const d of DAYS) masterSchedule[d.key] = {};
          return { students: [], masterSchedule, scheduleOverrides: {} };
        }),

      resetSchedule: () =>
        set(() => {
          const masterSchedule = {} as MasterSchedule;
          for (const d of DAYS) masterSchedule[d.key] = {};
          return { masterSchedule, scheduleOverrides: {} };
        }),

      toggleAbsent: (planId, day, studentId) =>
        set((state) => ({
          plans: mapPlan(state, planId, (p) => {
            const current = p.absences?.[day] ?? [];
            const absences = {
              ...emptyAbsences(),
              ...p.absences,
              [day]: current.includes(studentId)
                ? current.filter((s) => s !== studentId)
                : [...current, studentId],
            };
            return { ...p, absences };
          }),
        })),

      setClassInfo: (text) => set({ classInfo: text }),

      restoreBackup: (data) =>
        set((current) => ({
          plans: data.plans,
          // An export from before v15 still carries the old map.
          students: foldMissedServices(data.students),
          // A backup taken while a test schedule was open has the TEST in
          // masterSchedule and the real week parked beside it. Restoring
          // the live field verbatim would quietly promote that test.
          masterSchedule:
            data.parkedSchedule?.masterSchedule ?? data.masterSchedule,
          classInfo: data.classInfo,
          calendar: data.calendar ?? seedCalendar(),
          courses: data.courses ?? [],
          templates: data.templates ?? defaultTemplates(),
          staff: data.staff?.length ? data.staff : seedStaff(),
          scheduleOverrides:
            data.parkedSchedule?.scheduleOverrides ??
            data.scheduleOverrides ??
            {},
          scenarios: data.scenarios ?? [],
          // An import always lands on the real schedule, never inside a
          // test — but the test itself is kept in the list above, so a
          // half-finished experiment survives the round trip.
          activeScenarioId: null,
          parkedSchedule: null,
          lastPromotion: null,
          // A file from before encryption carries a config with no keys.
          // Restoring it must not undo the security update on this device,
          // or the app would go back to asking for one.
          syncConfig:
            isSealed(current.syncConfig) && !isSealed(data.syncConfig)
              ? current.syncConfig
              : data.syncConfig ?? null,
          lastPulledAt: data.lastPulledAt ?? "",
          lastCloudBackupAt: data.lastCloudBackupAt ?? "",
          // Deliberately not carried over: an import may come from another
          // device whose photo rows this room has never seen. Starting
          // empty makes the next push re-upload, which is only ever slow.
          photoSync: {},
          staffTime:
            data.parkedSchedule?.staffTime ??
            data.staffTime ??
            emptyStaffTime(),
          breakLog: data.breakLog ?? {},
          buses: data.buses ?? seedRoomInfo().buses,
          specialsGrid: data.specialsGrid ?? emptySpecialsGrid(),
          specialsDayByDate: data.specialsDayByDate ?? {},
          serviceProviders: data.serviceProviders ?? {},
          paraHideScored: data.paraHideScored ?? true,
          // Photos are never in an export or a backup, so a restore keeps
          // whatever faces this device already had rather than wiping
          // them — and the classroom passcode goes with them, since the
          // faces already uploaded were sealed with it.
          studentPhotos: current.studentPhotos,
          staffPhotos: current.staffPhotos,
          classLink: current.classLink,
          absentByDate: data.absentByDate ?? {},
          presentByDate: data.presentByDate ?? {},
          meetingPanels: data.meetingPanels ?? { attendance: true, today: true },
          awayRules: data.awayRules ?? DEFAULT_AWAY_RULES,
          // A restored backup's room is whatever is up there now, which
          // this device has no claim to know — so it re-sends once.
          scheduleSync: "",
          checkDismissals: data.checkDismissals ?? {},
          rubricRounds: data.rubricRounds ?? [],
          rubricResponses: data.rubricResponses ?? [],
          ...LIT_DEFAULTS,
          litSkills: data.litSkills ?? LIT_DEFAULTS.litSkills,
          litStudents: data.litStudents ?? LIT_DEFAULTS.litStudents,
          litWords: data.litWords ?? LIT_DEFAULTS.litWords,
          litMisses: data.litMisses ?? LIT_DEFAULTS.litMisses,
          litPriorityOrder: data.litPriorityOrder ?? LIT_DEFAULTS.litPriorityOrder,
          litVowelFocus: data.litVowelFocus ?? LIT_DEFAULTS.litVowelFocus,
          litPresentation: data.litPresentation ?? LIT_DEFAULTS.litPresentation,
          litCycle: data.litCycle ?? LIT_DEFAULTS.litCycle,
          litHandwritingSequence:
            data.litHandwritingSequence ?? LIT_DEFAULTS.litHandwritingSequence,
          goalOrder: data.goalOrder ?? "entered",
          paraGoalOrder: data.paraGoalOrder ?? "leastRecent",
          appTheme: data.appTheme ?? null,
          planSort: data.planSort ?? "week-asc",
          defaultWeek: data.defaultWeek ?? null,
          sessionTypes: data.sessionTypes?.length
            ? data.sessionTypes
            : seedSessionTypes(),
          weekInfoEnabled: data.weekInfoEnabled ?? false,
          weekInfoFields: data.weekInfoFields?.length ? data.weekInfoFields : ["Core word", "Weekly theme"],
          weekThemes: data.weekThemes ?? {},
          monthThemes: data.monthThemes ?? {},
          scheduleHistory: [],
          courseHistory: [],
        })),

      // --- Year Planner ---

      updateCalendar: (patch) =>
        set((state) => ({ calendar: { ...state.calendar, ...patch } })),

      setNoSchoolDay: (date, reason) =>
        set((state) => {
          const noSchoolDays = { ...state.calendar.noSchoolDays };
          if (reason === null) delete noSchoolDays[date];
          else noSchoolDays[date] = reason;
          return { calendar: { ...state.calendar, noSchoolDays } };
        }),

      importNoSchoolDays: (entries) =>
        set((state) => ({
          calendar: {
            ...state.calendar,
            noSchoolDays: { ...state.calendar.noSchoolDays, ...entries },
          },
        })),

      addCourse: (name, literacy) => {
        const id = uid();
        set((state) => ({
          courses: [
            ...state.courses,
            {
              id,
              name,
              studentIds: [],
              type: "reading" as const,
              meetingDays: ["mon", "tue", "wed", "thu", "fri"] as DayKey[],
              meetingRotation: [],
              skipDates: {},
              items: [],
              // An empty pointer, not a missing one: the course IS a
              // literacy course from the moment it is made, it just has
              // not been told how far along the group is working.
              ...(literacy ? { literacy: { throughSkillId: null } } : {}),
            },
          ],
        }));
        return id;
      },

      updateCourse: (id, patch) =>
        set((state) => ({
          courses: mapCourse(state.courses, id, (c) => ({ ...c, ...patch })),
        })),

      removeCourse: (id) =>
        set((state) => ({
          courses: state.courses.filter((c) => c.id !== id),
        })),

      addLesson: (courseId, templateId, title) => {
        const id = uid();
        set((state) => {
          const tpl = state.templates.find((t) => t.id === templateId);
          const course = state.courses.find((c) => c.id === courseId);
          // A structured literacy lesson has a fixed shape — the
          // fourteen components in order — so it ignores the template
          // list entirely rather than asking the teacher to rebuild it.
          const litSections = course?.literacy
            ? LIT_COMPONENTS.map((key) => ({
                id: uid(),
                name: LIT_COMPONENT_LABEL[key],
                content: "",
                visible: true,
              }))
            : null;
          const lesson: Lesson = {
            id,
            kind: "lesson",
            title,
            sections:
              litSections ??
              (tpl?.sections ?? []).map((s) => ({
                id: uid(),
                name: s.name,
                content: s.defaultContent,
                visible: s.visible,
              })),
            standards: tpl?.standards ?? "",
            notes: "",
            tags: [],
            attachments: [],
          };
          return {
            courses: mapCourse(state.courses, courseId, (c) => ({
              ...c,
              items: [...c.items, lesson],
            })),
          };
        });
        return id;
      },

      updateLesson: (courseId, lessonId, patch) =>
        set((state) => ({
          courses: mapCourse(state.courses, courseId, (c) => ({
            ...c,
            items: c.items.map((it) =>
              it.id === lessonId && it.kind === "lesson"
                ? { ...it, ...patch }
                : it,
            ),
          })),
        })),

      removeItem: (courseId, itemId) =>
        set((state) => ({
          courses: mapCourse(state.courses, courseId, (c) => ({
            ...c,
            items: c.items.filter((it) => it.id !== itemId),
          })),
        })),

      bumpItem: (courseId, itemId, n) =>
        set((state) => ({
          courses: mapCourse(state.courses, courseId, (c) => {
            const i = c.items.findIndex((it) => it.id === itemId);
            if (i < 0 || n === 0) return c;
            const items = [...c.items];
            if (n > 0) {
              const gaps: CourseItem[] = Array.from({ length: n }, () => ({
                id: uid(),
                kind: "gap" as const,
                label: "Open day",
              }));
              items.splice(i, 0, ...gaps);
            } else {
              let remove = -n;
              let j = i - 1;
              while (remove > 0 && j >= 0 && items[j].kind === "gap") {
                items.splice(j, 1);
                remove--;
                j--;
              }
            }
            return { ...c, items };
          }),
        })),

      extendLesson: (courseId, lessonId, n) =>
        set((state) => ({
          courses: mapCourse(state.courses, courseId, (c) => {
            const i = c.items.findIndex((it) => it.id === lessonId);
            const src = c.items[i];
            if (i < 0 || src.kind !== "lesson") return c;
            const copies = Array.from({ length: n }, () =>
              cloneLesson(src, " (cont.)"),
            );
            const items = [...c.items];
            items.splice(i + 1, 0, ...copies);
            return { ...c, items };
          }),
        })),

      setPinned: (courseId, lessonId, date) =>
        set((state) => ({
          courses: mapCourse(state.courses, courseId, (c) => ({
            ...c,
            items: c.items.map((it) =>
              it.id === lessonId && it.kind === "lesson"
                ? { ...it, pinnedDate: date ?? undefined }
                : it,
            ),
          })),
        })),

      setCourseSkipDate: (courseId, date, reason) =>
        set((state) => ({
          courses: mapCourse(state.courses, courseId, (c) => {
            const skipDates = { ...c.skipDates };
            if (reason === null) delete skipDates[date];
            else skipDates[date] = reason;
            return { ...c, skipDates };
          }),
        })),

      duplicateLessonInto: (targetCourseId, lesson) =>
        set((state) => ({
          courses: mapCourse(state.courses, targetCourseId, (c) => ({
            ...c,
            items: [...c.items, cloneLesson(lesson, " (copy)")],
          })),
        })),

      beginCourseStroke: () =>
        set((state) => ({
          courseHistory: [...state.courseHistory.slice(-49), state.courses],
        })),

      undoCourses: () =>
        set((state) => {
          const prev = state.courseHistory[state.courseHistory.length - 1];
          if (!prev) return state;
          return {
            courses: prev,
            courseHistory: state.courseHistory.slice(0, -1),
          };
        }),

      addTemplate: (name) =>
        set((state) => ({
          templates: [
            ...state.templates,
            { id: uid(), name, sections: [], standards: "" },
          ],
        })),

      updateTemplate: (id, patch) =>
        set((state) => ({
          templates: state.templates.map((t) =>
            t.id === id ? { ...t, ...patch } : t,
          ),
        })),

      removeTemplate: (id) =>
        set((state) => ({
          templates: state.templates.filter((t) => t.id !== id),
        })),

      addStaff: (name) =>
        set((state) => {
          const paras = state.staff.filter((s) => !s.isTeacher);
          if (paras.length >= MAX_PARAS) return state;
          // Capped at MAX_PARAS, and PARA_COLORS is at least that long,
          // so this never wraps onto a colour already in use.
          return {
            staff: [
              ...state.staff,
              {
                id: uid(),
                name,
                color: PARA_COLORS[paras.length % PARA_COLORS.length],
                active: true,
              },
            ],
          };
        }),

      updateStaff: (id, patch) =>
        set((state) => ({
          staff: state.staff.map((s) => (s.id === id ? { ...s, ...patch } : s)),
        })),

      removeStaff: (id) =>
        set((state) => ({
          staff: state.staff.filter((s) => s.id !== id || s.isTeacher),
        })),

      setStaffTimeSlot: (day, staffId, slot, kind) =>
        set((state) => {
          const dayGrid = { ...state.staffTime[day] };
          const slots = [...(dayGrid[staffId] ?? Array(SLOT_COUNT).fill(null))];
          slots[slot] = kind;
          dayGrid[staffId] = slots;
          return { staffTime: { ...state.staffTime, [day]: dayGrid } };
        }),

      setBreakLog: (date, patch) =>
        set((state) => {
          const base = state.breakLog[date] ?? { note: "" };
          return {
            breakLog: { ...state.breakLog, [date]: { ...base, ...patch } },
          };
        }),

      setServiceProvider: (service, name) =>
        set((state) => ({
          serviceProviders: { ...state.serviceProviders, [service]: name },
        })),
      moveStaff: (id, dir) =>
        set((state) => {
          const list = [...state.staff];
          const from = list.findIndex((s) => s.id === id);
          // The teacher stays put; paras reorder among themselves.
          if (from < 0 || list[from].isTeacher) return state;
          let to = from + dir;
          while (list[to]?.isTeacher) to += dir;
          if (to < 0 || to >= list.length) return state;
          [list[from], list[to]] = [list[to], list[from]];
          return { staff: list };
        }),

      setBuses: (buses) => set({ buses }),
      setSpecialsDays: (days) =>
        set((state) => ({ specialsGrid: { ...state.specialsGrid, days } })),

      setSpecialsCell: (day, studentId, entries) =>
        set((state) => ({
          specialsGrid: {
            ...state.specialsGrid,
            cells: {
              ...state.specialsGrid.cells,
              [day]: { ...state.specialsGrid.cells[day], [studentId]: entries },
            },
          },
        })),

      /** null clears the mark for that date and falls back to plain
       *  "Specials"; "" means the day is explicitly a no-specials day. */
      setSpecialsDayForDate: (date, day) =>
        set((state) => {
          const next = { ...state.specialsDayByDate };
          if (day === null) delete next[date];
          else next[date] = day;
          return { specialsDayByDate: next };
        }),
      setParaHideScored: (on) => set({ paraHideScored: on }),

      setStudentPhoto: (studentId, dataUrl) =>
        set((state) => {
          const next = { ...state.studentPhotos };
          if (dataUrl) next[studentId] = dataUrl;
          else delete next[studentId];
          return { studentPhotos: next };
        }),

      setStaffPhoto: (staffId, dataUrl) =>
        set((state) => {
          const next = { ...state.staffPhotos };
          if (dataUrl) next[staffId] = dataUrl;
          else delete next[staffId];
          return { staffPhotos: next };
        }),

      setAttendance: (date, studentId, out) =>
        set((state) => {
          const day = new Set(state.absentByDate[date] ?? []);
          if (out) day.add(studentId);
          else day.delete(studentId);
          const next = { ...state.absentByDate };
          if (day.size) next[date] = [...day];
          else delete next[date];
          // Marking someone away retracts their sign-in, so a card can
          // never read as both here and gone.
          const inYet = new Set(state.presentByDate[date] ?? []);
          if (out) inYet.delete(studentId);
          const present = { ...state.presentByDate };
          if (inYet.size) present[date] = [...inYet];
          else delete present[date];
          return { absentByDate: next, presentByDate: present };
        }),

      signIn: (date, studentId) =>
        set((state) => {
          // A tap means "I am here" and nothing else: it is not a toggle,
          // so a second tap is harmless, and it clears an away mark
          // because a child who is standing at the screen has arrived.
          const inYet = new Set(state.presentByDate[date] ?? []);
          inYet.add(studentId);
          const away = new Set(state.absentByDate[date] ?? []);
          away.delete(studentId);
          const nextAbsent = { ...state.absentByDate };
          if (away.size) nextAbsent[date] = [...away];
          else delete nextAbsent[date];
          return {
            presentByDate: { ...state.presentByDate, [date]: [...inYet] },
            absentByDate: nextAbsent,
          };
        }),

      applyAttendance: (date, rows) =>
        set((state) => {
          const nextAbsent = { ...state.absentByDate };
          if (rows.away.length) nextAbsent[date] = rows.away;
          else delete nextAbsent[date];
          const nextPresent = { ...state.presentByDate };
          if (rows.present.length) nextPresent[date] = rows.present;
          else delete nextPresent[date];
          return { absentByDate: nextAbsent, presentByDate: nextPresent };
        }),

      setClassLink: (v) => set({ classLink: v }),

      setMeetingPanel: (key, on) =>
        set((state) => ({
          meetingPanels: { ...state.meetingPanels, [key]: on },
        })),

      setAwayRules: (v) => set({ awayRules: v }),
      setScheduleSync: (v) => set({ scheduleSync: v }),

      addLitWord: (text) =>
        set((state) => {
          const clean = text.trim();
          if (!clean) return state;
          return {
            litWords: [
              ...state.litWords,
              makeWord(uid(), clean, state.litSkills),
            ],
          };
        }),

      updateLitWord: (id, word) =>
        set((state) => ({
          litWords: state.litWords.map((w) => (w.id === id ? word : w)),
        })),

      removeLitWord: (id) =>
        set((state) => ({ litWords: state.litWords.filter((w) => w.id !== id) })),

      setLitSetting: (key, v) => set({ [key]: v } as Partial<PlanStore>),

      setLitSkills: (v) => set({ litSkills: v }),

      updateLitSkill: (id, patch) =>
        set((state) => ({
          litSkills: state.litSkills.map((x) =>
            x.id === id ? { ...x, ...patch } : x,
          ),
        })),

      moveLitSkill: (id, by) =>
        set((state) => {
          const i = state.litSkills.findIndex((x) => x.id === id);
          const j = i + by;
          if (i < 0 || j < 0 || j >= state.litSkills.length) return state;
          const next = [...state.litSkills];
          [next[i], next[j]] = [next[j], next[i]];
          return { litSkills: next };
        }),

      removeLitSkill: (id) =>
        set((state) => ({
          litSkills: state.litSkills.filter((x) => x.id !== id),
          // A pointer at the skill that just went would put nothing in
          // play, silently. Step it back to the one before instead.
          courses: state.courses.map((c) =>
            c.literacy?.throughSkillId === id
              ? {
                  ...c,
                  literacy: {
                    ...c.literacy,
                    throughSkillId:
                      state.litSkills[
                        Math.max(
                          0,
                          state.litSkills.findIndex((x) => x.id === id) - 1,
                        )
                      ]?.id ?? null,
                  },
                }
              : c,
          ),
        })),

      addLitSkill: (label) =>
        set((state) => ({
          litSkills: [
            ...state.litSkills,
            { id: uid(), label, cards: [] },
          ],
        })),

      setLitPointer: (target, v) =>
        set((state) => {
          if (target.studentId) {
            const prev = state.litStudents[target.studentId] ?? {};
            return {
              litStudents: {
                ...state.litStudents,
                [target.studentId]: { ...prev, pointer: v },
              },
            };
          }
          return {
            courses: state.courses.map((c) =>
              c.id === target.courseId ? { ...c, literacy: v } : c,
            ),
          };
        }),

      markCheckOff: (id, on) =>
        set((state) => {
          const next = { ...state.checkDismissals };
          if (on) next[id] = todayISO();
          else delete next[id];
          return { checkDismissals: next };
        }),

      clearCheckMarks: () => set({ checkDismissals: {} }),

      pruneCheckMarks: (liveIds) =>
        set((state) => {
          const live = new Set(liveIds);
          const today = todayISO();
          const next: Record<string, string> = {};
          for (const [id, when] of Object.entries(state.checkDismissals))
            // Keep only today's ticks, and only for findings still there.
            if (when === today && live.has(id)) next[id] = when;
          return Object.keys(next).length ===
            Object.keys(state.checkDismissals).length
            ? {}
            : { checkDismissals: next };
        }),
      addRubricRound: (round) =>
        set((state) => ({ rubricRounds: [...state.rubricRounds, round] })),

      patchRubricRound: (id, patch) =>
        set((state) => ({
          rubricRounds: state.rubricRounds.map((r) =>
            r.id === id ? { ...r, ...patch } : r,
          ),
        })),

      closeRubricRound: (id) =>
        set((state) => ({
          rubricRounds: state.rubricRounds.map((r) =>
            r.id === id ? { ...r, closedAt: new Date().toISOString() } : r,
          ),
        })),

      // Reopening clears `closedAt` and moves the due date: the date is
      // what shuts a round, so putting one back without a new date
      // would close it again the moment it was looked at.
      reopenRubricRound: (id, due) =>
        set((state) => ({
          rubricRounds: state.rubricRounds.map((r) =>
            r.id === id ? { ...r, closedAt: undefined, due } : r,
          ),
        })),

      removeRubricRound: (id) =>
        set((state) => ({
          rubricRounds: state.rubricRounds.filter((r) => r.id !== id),
          rubricResponses: state.rubricResponses.filter(
            (r) => r.roundId !== id,
          ),
        })),

      // Append-only, and duplicates are dropped by timestamp: the same
      // answer can arrive twice (a pull that overlaps a local save) and
      // the count of who answered must not double.
      addRubricResponses: (rows) =>
        set((state) => {
          if (!rows.length) return state;
          const seen = new Set(
            state.rubricResponses.map(
              (r) =>
                `${r.roundId}|${r.studentId}|${r.goalId}|${r.categoryId}|${r.rater}|${r.at}`,
            ),
          );
          const add = rows.filter(
            (r) =>
              !seen.has(
                `${r.roundId}|${r.studentId}|${r.goalId}|${r.categoryId}|${r.rater}|${r.at}`,
              ),
          );
          return add.length
            ? { rubricResponses: [...state.rubricResponses, ...add] }
            : state;
        }),

      setGoalOrder: (v) => set({ goalOrder: v }),
      setParaGoalOrder: (v) => set({ paraGoalOrder: v }),
      setAppTheme: (t) => set({ appTheme: t }),
      setPlanSort: (sort) => set({ planSort: sort }),
      setDefaultWeekFromPlan: (planId) =>
        set((state) => {
          const p = state.plans.find((x) => x.id === planId);
          if (!p) return state;
          return {
            defaultWeek: {
              savedAt: new Date().toISOString(),
              blocks: p.timeBlocks.map((b) => ({
                time: b.time,
                rows: b.rows.map((r) => ({ name: r.name, type: r.type })),
              })),
            },
          };
        }),
      clearDefaultWeek: () => set({ defaultWeek: null }),
      addSessionType: () =>
        set((state) => ({
          sessionTypes: [
            ...state.sessionTypes,
            { id: uid(), label: "New subject", color: "#e2e8f0" },
          ],
        })),
      updateSessionType: (id, patch) =>
        set((state) => ({
          sessionTypes: state.sessionTypes.map((t) =>
            t.id === id ? { ...t, ...patch } : t,
          ),
        })),
      removeSessionType: (id) =>
        set((state) => ({
          sessionTypes: state.sessionTypes.filter((t) => t.id !== id),
        })),
      setPlanArchived: (id, archived) =>
        set((state) => ({
          plans: state.plans.map((p) =>
            p.id === id ? { ...p, archived } : p,
          ),
        })),
      setWeekInfoEnabled: (on) => set({ weekInfoEnabled: on }),
      setWeekInfoFields: (fields) => set({ weekInfoFields: fields }),
      setWeekTheme: (monday, idx, value) =>
        set((state) => {
          const row = [...(state.weekThemes[monday] ?? [])];
          row[idx] = value;
          return { weekThemes: { ...state.weekThemes, [monday]: row } };
        }),
      setMonthTheme: (ym, value) =>
        set((state) => ({
          monthThemes: { ...state.monthThemes, [ym]: value },
        })),
    }),
    {
      name: DEMO ? DEMO_STORE_KEY : "lesson-plan-app",
      version: 24,
      partialize: (state) => ({
        plans: state.plans,
        students: state.students,
        masterSchedule: state.masterSchedule,
        classInfo: state.classInfo,
        calendar: state.calendar,
        courses: state.courses,
        templates: state.templates,
        staff: state.staff,
        scheduleOverrides: state.scheduleOverrides,
        scheduleNotes: state.scheduleNotes,
        scenarios: state.scenarios,
        activeScenarioId: state.activeScenarioId,
        parkedSchedule: state.parkedSchedule,
        lastPromotion: state.lastPromotion,
        syncConfig: state.syncConfig,
        lastPulledAt: state.lastPulledAt,
        lastCloudBackupAt: state.lastCloudBackupAt,
        syncPaused: state.syncPaused,
        photoSync: state.photoSync,
        staffTime: state.staffTime,
        breakLog: state.breakLog,
        buses: state.buses,
        specialsGrid: state.specialsGrid,
        specialsDayByDate: state.specialsDayByDate,
        serviceProviders: state.serviceProviders,
        paraHideScored: state.paraHideScored,
        studentPhotos: state.studentPhotos,
        staffPhotos: state.staffPhotos,
        absentByDate: state.absentByDate,
        presentByDate: state.presentByDate,
        classLink: state.classLink,
        meetingPanels: state.meetingPanels,
        awayRules: state.awayRules,
        scheduleSync: state.scheduleSync,
        checkDismissals: state.checkDismissals,
        rubricRounds: state.rubricRounds,
        rubricResponses: state.rubricResponses,
        litSkills: state.litSkills,
        litStudents: state.litStudents,
        litWords: state.litWords,
        litMisses: state.litMisses,
        litPriorityOrder: state.litPriorityOrder,
        litVowelFocus: state.litVowelFocus,
        litVowelCap: state.litVowelCap,
        litVowelCycle: state.litVowelCycle,
        litPresentation: state.litPresentation,
        litCycle: state.litCycle,
        litHandwritingSequence: state.litHandwritingSequence,
        goalOrder: state.goalOrder,
        paraGoalOrder: state.paraGoalOrder,
        appTheme: state.appTheme,
        planSort: state.planSort,
        defaultWeek: state.defaultWeek,
        sessionTypes: state.sessionTypes,
        weekInfoEnabled: state.weekInfoEnabled,
        weekInfoFields: state.weekInfoFields,
        weekThemes: state.weekThemes,
        monthThemes: state.monthThemes,
      }),
      migrate: (persisted: unknown, version: number) => {
        const state = persisted as Partial<PersistedState>;
        // v15: the missed-services log became a list, so the same service
        // can be lost twice in a day and each occasion can carry its own
        // time and reason. The old map had one slot per date+service and
        // no room for either — those entries come across with the minutes
        // intact and the new fields blank.
        if (version < 15 && state.students)
          state.students = foldMissedServices(state.students);
        // v10: the student day became 8:40–3:45 (28 slots). Older grids
        // stored 30 slots (8:30–4:00); drop the first and last rows so
        // painted schedules stay aligned.
        if (version < 10) {
          const shift = <T,>(arr: T[]) =>
            arr.length > 28 ? arr.slice(1, 29) : arr;
          if (state.masterSchedule) {
            for (const day of Object.values(state.masterSchedule)) {
              for (const id of Object.keys(day)) day[id] = shift(day[id]);
            }
          }
          if (state.scheduleOverrides) {
            for (const day of Object.values(state.scheduleOverrides)) {
              for (const id of Object.keys(day)) day[id] = shift(day[id]);
            }
          }
          if (state.staffTime) {
            for (const day of Object.values(state.staffTime)) {
              for (const id of Object.keys(day)) day[id] = shift(day[id]);
            }
          }
        }
        // v13: Specials became a per-student grid. The old rows were
        // free text ("Open gym 8:55-9:55"); their labels are worth
        // keeping as the rotation days, the times are not.
        if (version < 13) {
          const legacy = (state as unknown as { specials?: SpecialSlot[] })
            .specials;
          if (!state.specialsGrid) {
            const days = (legacy ?? [])
              .map((x) => x.label.trim())
              .filter(Boolean);
            state.specialsGrid = days.length
              ? { days, cells: {} }
              : emptySpecialsGrid();
          }
          if (!state.specialsDayByDate) state.specialsDayByDate = {};
          delete (state as unknown as { specials?: SpecialSlot[] }).specials;
        }
        // v12: Gen Ed (No Support) joined the service list — general-ed
        // time with no adult from this room, kept apart from supported
        // inclusion minutes.
        if (version < 12 && state.students) {
          for (const st of state.students) {
            if (st.targets && st.targets.genEdNS === undefined)
              st.targets.genEdNS = 0;
          }
        }
        // v11: Extracurricular joined the service list (lunch coverage).
        // Existing students have no target for it yet.
        if (version < 11 && state.students) {
          for (const st of state.students) {
            if (st.targets && st.targets.extra === undefined) st.targets.extra = 0;
          }
        }
        return {
          ...state,
          plans: (state.plans ?? []).map((p) => ({
            ...p,
            absences: { ...emptyAbsences(), ...p.absences },
            timeBlocks: p.timeBlocks.map((b) => ({
              ...b,
              rows: b.rows.map((r) =>
                migrateRow(r as unknown as Record<string, unknown>),
              ),
            })),
          })),
          // v3: students + master schedule + class info, seeded from the
          // Morse INT-R spreadsheet on first upgrade.
          students: (state.students?.length
            ? state.students
            : seedStudents()
          ).map((st) => ({ ...st, data: st.data ?? {} })),
          masterSchedule: state.masterSchedule ?? seedMasterSchedule(),
          classInfo: state.classInfo ?? MORSE_SEED.classInfo,
          // v4: Year Planner — courses, lesson templates (calendar is
          // normalized in the v9 block below).
          courses: state.courses ?? [],
          templates: state.templates?.length
            ? state.templates
            : defaultTemplates(),
          // v5: staff roster — cell colors follow the person, not the
          // service. The teacher first, then paras.
          staff: state.staff?.length ? state.staff : seedStaff(),
          // v6: per-date schedule overrides on top of the default week.
          scheduleOverrides: state.scheduleOverrides ?? {},
          // v16: test schedules. Nothing to convert — an existing store
          // simply has none, and its schedule is the real one.
          scenarios: state.scenarios ?? [],
          activeScenarioId: state.activeScenarioId ?? null,
          parkedSchedule: state.parkedSchedule ?? null,
          lastPromotion: state.lastPromotion ?? null,
          // v8: para sync config + pull cursor.
          syncConfig: state.syncConfig ?? null,
          lastPulledAt: state.lastPulledAt ?? "",
          lastCloudBackupAt: state.lastCloudBackupAt ?? "",
          // v14: photos moved out of the pushed room state into their own
          // rows; this tracks which ones are already up there.
          photoSync: state.photoSync ?? {},
          // v9: staff lunch/plan tracking, break log, room info, quarters.
          staffTime: state.staffTime ?? emptyStaffTime(),
          breakLog: state.breakLog ?? {},
          buses: state.buses ?? seedRoomInfo().buses,
          specialsGrid: state.specialsGrid ?? emptySpecialsGrid(),
          specialsDayByDate: state.specialsDayByDate ?? {},
          serviceProviders: state.serviceProviders ?? {},
          paraHideScored: state.paraHideScored ?? true,
          // v18: classroom screens.
          studentPhotos: state.studentPhotos ?? {},
          // v21: the adults get faces too.
          staffPhotos: state.staffPhotos ?? {},
          absentByDate: state.absentByDate ?? {},
          // v19: sign-ins, and the classroom link.
          presentByDate: state.presentByDate ?? {},
          classLink: state.classLink ?? null,
          meetingPanels: state.meetingPanels ?? { attendance: true, today: true },
          // v20: what the rotation screen counts as out of the room. The
          // default reproduces the rule that used to be hard-coded, so an
          // existing store's board looks exactly as it did.
          awayRules: state.awayRules ?? DEFAULT_AWAY_RULES,
          scheduleSync: state.scheduleSync ?? "",
          // v22: ticks on the Schedule check page.
          checkDismissals: state.checkDismissals ?? {},
          // v24: rubrics sent to other staff. Nothing to backfill — a
          // goal without a `rubric` simply does not offer one.
          rubricRounds: state.rubricRounds ?? [],
          rubricResponses: state.rubricResponses ?? [],
          // v23: the structured literacy lesson app. An existing store
          // has none of it, and an empty scope and sequence is the
          // honest starting point — nothing is in play until the teacher
          // loads one.
          ...LIT_DEFAULTS,
          litSkills: state.litSkills ?? LIT_DEFAULTS.litSkills,
          litStudents: state.litStudents ?? LIT_DEFAULTS.litStudents,
          litWords: state.litWords ?? LIT_DEFAULTS.litWords,
          litMisses: state.litMisses ?? LIT_DEFAULTS.litMisses,
          litPriorityOrder:
            state.litPriorityOrder ?? LIT_DEFAULTS.litPriorityOrder,
          litVowelFocus: state.litVowelFocus ?? LIT_DEFAULTS.litVowelFocus,
          litPresentation:
            state.litPresentation ?? LIT_DEFAULTS.litPresentation,
          litCycle: state.litCycle ?? LIT_DEFAULTS.litCycle,
          litHandwritingSequence:
            state.litHandwritingSequence ?? LIT_DEFAULTS.litHandwritingSequence,
          // v17: goal ordering. The defaults reproduce what each side
          // already did, so an existing store looks unchanged.
          goalOrder: state.goalOrder ?? "entered",
          paraGoalOrder: state.paraGoalOrder ?? "leastRecent",
          appTheme: state.appTheme ?? null,
          planSort: state.planSort ?? "week-asc",
          defaultWeek: state.defaultWeek ?? null,
          sessionTypes: state.sessionTypes?.length
            ? state.sessionTypes
            : seedSessionTypes(),
          weekInfoEnabled: state.weekInfoEnabled ?? false,
          weekInfoFields: state.weekInfoFields?.length ? state.weekInfoFields : ["Core word", "Weekly theme"],
          weekThemes: state.weekThemes ?? {},
          monthThemes: state.monthThemes ?? {},
          syncPaused: state.syncPaused ?? false,
          calendar: {
            ...(state.calendar ?? seedCalendar()),
            quarterEnds: state.calendar?.quarterEnds ?? [],
          },
        } as PlanStore;
      },
    },
  ),
);

// The off switch is enforced where every request leaves the app, not at
// each caller: a sync path written later is covered without remembering.
setSyncPaused(!!usePlanStore.getState().syncPaused);
usePlanStore.subscribe((s) => setSyncPaused(!!s.syncPaused));
