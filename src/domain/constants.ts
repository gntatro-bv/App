import type { DayOfWeek, Setting } from "./types";

export const DAYS: DayOfWeek[] = ["Mon", "Tue", "Wed", "Thu", "Fri"];

export const DEFAULT_SETTINGS: Setting[] = [
  { id: "set_gen_ed", name: "Gen-Ed Classroom", kind: "gen-ed" },
  { id: "set_sped", name: "INT-R", kind: "sped" },
  { id: "set_ot", name: "OT Room", kind: "ot" },
  { id: "set_pt", name: "PT Room", kind: "pt" },
  { id: "set_speech", name: "Speech Room", kind: "speech" },
  { id: "set_sw", name: "Social Work Room", kind: "sw" },
  { id: "set_specials", name: "Specials", kind: "specials" },
  { id: "set_recess", name: "Recess", kind: "recess" },
  { id: "set_student_lunch", name: "Student Lunch Support", kind: "student-lunch" },
  { id: "set_lunch", name: "Lunch", kind: "lunch" },
];

// Default daily school window: 8:00 - 15:30, 15-min slots.
export const DEFAULT_DAY_START = 8 * 60;
export const DEFAULT_DAY_END = 15 * 60 + 30;
export const DEFAULT_SLOT_MIN = 15;

// Palette for new paras (pastel, high-contrast on black text).
export const PARA_COLOR_PALETTE = [
  "#fde68a", // amber
  "#bbf7d0", // green
  "#bfdbfe", // blue
  "#fbcfe8", // pink
  "#ddd6fe", // violet
  "#fecaca", // red
  "#a7f3d0", // teal
  "#fed7aa", // orange
];

export function nextParaColor(used: string[]): string {
  for (const c of PARA_COLOR_PALETTE) if (!used.includes(c)) return c;
  return PARA_COLOR_PALETTE[used.length % PARA_COLOR_PALETTE.length];
}
