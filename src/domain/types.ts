// Domain types for the SpEd Scheduler app.
// Times are stored as "minutes since midnight" (0-1439). Slots are indices
// into a grid that starts at AppSettings.dayStart and steps by slotMinutes.

export type SettingKind =
  | "gen-ed"
  | "sped"
  | "ot"
  | "speech"
  | "pt"
  | "sw"
  | "lunch"
  | "specials"
  | "recess"
  | "student-lunch";

export type SupportLevel = "1:1" | "small-group" | "independent";

export type DayOfWeek = "Mon" | "Tue" | "Wed" | "Thu" | "Fri";

export interface ServiceDayTarget {
  day: DayOfWeek;
  minutes: number; // minutes on this day
}

export interface IEPTargets {
  // Gen-Ed and SpEd are per-day rows: warnings check each day's scheduled
  // minutes against the sum of that day's rows. Pull-out services (OT,
  // Speech, PT, Social Work) are weekly totals that can be met on any day.
  genEd: ServiceDayTarget[];
  sped: ServiceDayTarget[];
  ot: number; // minutes per week
  speech: number;
  pt: number;
  sw: number; // social work
}

export interface Student {
  id: string;
  name: string;
  grade: string;
  iep: IEPTargets;
  supportLevel: SupportLevel;
  lunchSupportRequired: boolean; // if true, warn on days without a student-lunch block
}

export interface ParaLunchRule {
  lengthMin: number; // required lunch length
  windowStart: number; // earliest minutes-since-midnight
  windowEnd: number; // latest minutes-since-midnight for lunch to end
}

export interface Para {
  id: string;
  name: string;
  color: string; // hex color used on the schedule grid, e.g. "#fde68a"
  shiftStart: number; // minutes since midnight
  shiftEnd: number;
  lunch: ParaLunchRule; // lengthMin === 0 means no lunch required for this person
  maxConsecutiveMin: number;
  maxDailyMin: number;
  countsAsSped: boolean; // when on a block, student minutes count as sped regardless of room
  isTeacher: boolean; // the primary teacher: exempt from para-specific warnings
}

export interface Setting {
  id: string;
  name: string;
  kind: SettingKind;
}

export interface Block {
  id: string;
  day: DayOfWeek;
  startSlot: number; // slot index
  endSlot: number; // exclusive
  settingId: string;
  studentIds: string[];
  paraIds: string[];
  providerId?: string; // OT or Speech provider name
  label?: string;
}

export interface AppSettings {
  dayStart: number; // minutes since midnight, e.g. 8:00 -> 480
  dayEnd: number; // e.g. 15:30 -> 930
  slotMinutes: number; // e.g. 15
  activeDays: DayOfWeek[];
}

export interface Roster {
  students: Student[];
  paras: Para[];
  settings: Setting[];
  providers: string[]; // names of OT/Speech providers
}

export interface DayNote {
  day: DayOfWeek;
  text: string;
}

export interface ScheduleData {
  blocks: Record<string, Block>;
  notes?: Partial<Record<DayOfWeek, string>>;
}

// Warnings produced by the pure engine.
export type WarningSeverity = "error" | "warn" | "info";

interface BaseWarning {
  id: string;
  severity: WarningSeverity;
  message: string;
  blockIds?: string[];
}

export interface StudentMinuteWarning extends BaseWarning {
  kind: "student-minutes";
  studentId: string;
  setting: "gen-ed" | "sped" | "ot" | "speech" | "pt" | "sw";
  day?: DayOfWeek; // absent for weekly checks (ot/speech/pt/sw)
  targetMin: number;
  actualMin: number;
  deltaMin: number; // negative = short
}

export interface StudentDoubleBookedWarning extends BaseWarning {
  kind: "student-double-booked";
  studentId: string;
  day: DayOfWeek;
}

export interface StudentSupportWarning extends BaseWarning {
  kind: "student-support";
  studentId: string;
  day: DayOfWeek;
}

export interface StudentLunchSupportWarning extends BaseWarning {
  kind: "student-lunch-support";
  studentId: string;
  day: DayOfWeek;
}

export interface ParaLunchWarning extends BaseWarning {
  kind: "para-lunch";
  paraId: string;
  day: DayOfWeek;
}

export interface ParaConsecutiveWarning extends BaseWarning {
  kind: "para-consecutive";
  paraId: string;
  day: DayOfWeek;
  consecutiveMin: number;
  limit: number;
}

export interface ParaDailyMaxWarning extends BaseWarning {
  kind: "para-daily-max";
  paraId: string;
  day: DayOfWeek;
  workedMin: number;
  limit: number;
}

export interface ParaDoubleBookedWarning extends BaseWarning {
  kind: "para-double-booked";
  paraId: string;
  day: DayOfWeek;
}

export interface ProviderConflictWarning extends BaseWarning {
  kind: "provider-conflict";
  providerId: string;
  day: DayOfWeek;
}

export type Warning =
  | StudentMinuteWarning
  | StudentDoubleBookedWarning
  | StudentSupportWarning
  | StudentLunchSupportWarning
  | ParaLunchWarning
  | ParaConsecutiveWarning
  | ParaDailyMaxWarning
  | ParaDoubleBookedWarning
  | ProviderConflictWarning;
