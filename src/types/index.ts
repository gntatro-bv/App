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
