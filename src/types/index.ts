export type SessionType =
  | "reading"
  | "writing"
  | "math"
  | "sel"
  | "transition"
  | "para"
  | "independent";

export type CellStyle = "normal" | "pullout" | "unavailable";

export type DayKey = "mon" | "tue" | "wed" | "thu" | "fri";

/** IEP service categories tracked for weekly minutes. */
export type Service = "sped" | "genEd" | "speech" | "ot" | "pt";

export const SERVICES: { key: Service; label: string }[] = [
  { key: "sped", label: "SPED (INT-R)" },
  { key: "genEd", label: "Gen Ed" },
  { key: "speech", label: "Speech" },
  { key: "ot", label: "OT" },
  { key: "pt", label: "PT" },
];

/** Minutes per 15-minute schedule block. */
export const MINUTES_PER_SLOT = 15;

export interface GoalDef {
  id: string;
  label: string;
  type: "percent" | "numeric";
  max: number;
}

export interface Student {
  id: string;
  /** Short display name used in schedule columns (e.g. "Maggie"). */
  name: string;
  fullName: string;
  /** Required IEP service minutes per week. */
  targets: Record<Service, number>;
  /** IEP goal definitions — used by data logging. */
  goals: GoalDef[];
}

/** One 15-minute block in a student's schedule. null = empty. */
export interface ScheduleCell {
  activity: string;
  service: Service | "";
}

/** day → studentId → 30 slots (8:30–4:00). */
export type MasterSchedule = Record<
  DayKey,
  Record<string, (ScheduleCell | null)[]>
>;

export interface DayCell {
  text: string;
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
}

export const DAYS: { key: DayKey; label: string }[] = [
  { key: "mon", label: "Monday" },
  { key: "tue", label: "Tuesday" },
  { key: "wed", label: "Wednesday" },
  { key: "thu", label: "Thursday" },
  { key: "fri", label: "Friday" },
];

export const SESSION_TYPES: { value: SessionType; label: string }[] = [
  { value: "reading", label: "Reading" },
  { value: "writing", label: "Writing" },
  { value: "math", label: "Math" },
  { value: "sel", label: "SEL" },
  { value: "transition", label: "Transition" },
  { value: "para", label: "Para" },
  { value: "independent", label: "Independent" },
];

export function emptyAbsences(): Record<DayKey, string[]> {
  return { mon: [], tue: [], wed: [], thu: [], fri: [] };
}

