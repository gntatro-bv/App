export type PersonKind = "student" | "adult";

export type SupportLevel = "1:1" | "small-group" | "independent";

/** Weekly IEP service-minute targets. From the SpEd Scheduler. */
export type IEPTargets = {
  genEdMinutesWeek: number;
  spedMinutesWeek: number;
  otMinutesWeek: number;
  speechMinutesWeek: number;
};

/** The paperwork side of a student. Optional: no plan, no warnings. */
export type StudentPlan = {
  grade: string;
  supportLevel: SupportLevel;
  /** Warn above this many room changes in a day. */
  transitionThreshold: number;
  iep: IEPTargets;
};

/** Contractual limits on an adult, so the schedule can be checked against them. */
export type AdultRules = {
  shiftStart: string;
  shiftEnd: string;
  lunchLengthMin: number;
  lunchWindowStart: string;
  lunchWindowEnd: string;
  maxConsecutiveMin: number;
  maxDailyMin: number;
  transitionThreshold: number;
};

export type Person = {
  id: string;
  name: string;
  kind: PersonKind;
  /** Key into the IndexedDB photo store. Null until a photo is added. */
  photoId: string | null;
  photoUpdatedAt: string | null;
  /** Students only. Absent until you fill it in, and absent means no warnings. */
  plan?: StudentPlan;
  /** Adults only. Same — absent means this adult is not checked. */
  rules?: AdultRules;
};

export type ColorKey =
  | "red"
  | "orange"
  | "amber"
  | "green"
  | "teal"
  | "sky"
  | "blue"
  | "purple"
  | "pink"
  | "slate";

/**
 * From the SpEd Scheduler. Decides which IEP bucket a block's minutes land in,
 * and — via inRoom below — which side of the board the children appear on.
 */
export type SettingKind =
  | "sped"
  | "gen-ed"
  | "ot"
  | "speech"
  | "lunch"
  | "specials";

export type Station = {
  id: string;
  name: string;
  emoji: string;
  /** What they are working on here. */
  activity: string;
  colorKey: ColorKey;
  kind: SettingKind;
  /**
   * Whether this happens in your classroom. Defaults from `kind` — only "sped"
   * is with you — but stays overridable for the gen-ed block that happens to
   * run in your room.
   */
  inRoom: boolean;
  /** Prefills the leader when a block is created here. */
  defaultLeaderId: string | null;
  /** Optional uploaded picture of this kind of group. Keyed into the photo store. */
  photoId: string | null;
  photoUpdatedAt: string | null;
};

/** Monday through Friday, matching Date.getDay(). */
export type Weekday = 1 | 2 | 3 | 4 | 5;

/**
 * A set of children, in one place, with whoever has them, between two wall-clock
 * times.
 *
 * This is the scheduler's shape rather than a fixed-groups one: the children in
 * the block *are* the group. That is how a resource room actually works, it is
 * what IEP minutes are counted against, and it means a speech slot is simply a
 * block with one child in it — no separate kind of thing to keep in step.
 */
export type Block = {
  id: string;
  studentIds: string[];
  stationId: string | null;
  /** You, a para, or several. */
  leaderIds: string[];
  /** An outside provider — the speech therapist, the OT. Free text. */
  providerId: string | null;
  /** Shown instead of the station name when set. */
  label: string;
  /** "HH:MM", 24-hour. */
  start: string;
  end: string;
  /** Which days this block runs. All five for something that never changes. */
  weekdays: Weekday[];
};

export type Schedule = {
  blocks: Block[];
  /** Names of outside providers, for conflict checking. */
  providers: string[];
};

export type Attendance = "here" | "absent";

export type FeelingKey =
  | "happy"
  | "calm"
  | "tired"
  | "silly"
  | "sad"
  | "mad"
  | "worried";

export type WeatherKey =
  | "sunny"
  | "cloudy"
  | "rainy"
  | "stormy"
  | "snowy"
  | "windy";

export type QuestionChoice = { id: string; label: string; emoji: string };
export type Question = { prompt: string; choices: QuestionChoice[] };

/** The parts of the morning meeting board that can be switched off. */
export type MeetingSectionKey =
  | "calendar"
  | "weather"
  | "feelings"
  | "question"
  | "staff";

export type MeetingSections = Record<MeetingSectionKey, boolean>;

export type Settings = {
  /** First day of school, for the "day N" counter. */
  schoolYearStart: string;
  autoAdvance: boolean;
  chimeEnabled: boolean;
  /** Which panels appear under the faces. The faces themselves never turn off. */
  sections: MeetingSections;
};

/** The shape that gets encrypted and pushed to the gist. */
export type SyncPayload = {
  version: 1;
  exportedAt: string;
  students: Person[];
  adults: Person[];
  stations: Station[];
  schedule: Schedule;
  question: Question;
  settings: Settings;
};
