import type {
  ColorKey,
  Person,
  Schedule,
  SettingKind,
  Station,
  Weekday,
} from "../types";
import { ALL_WEEKDAYS, defaultInRoom, toHHMM } from "./schedule";
import { nextColor } from "./colors";
import { uid } from "./id";

/*
 * The SpEd Scheduler kept its state in localStorage under "sped-scheduler-v1".
 * This reads that save and converts it, so merging the two apps does not mean
 * retyping a schedule that already exists.
 *
 * Its blocks were slot indices against a day-start; ours are wall-clock times.
 * Its paras are our adults, its settings our places.
 */

export const SPED_SCHEDULER_KEY = "sped-scheduler-v1";

const DAY_TO_WEEKDAY: Record<string, Weekday> = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
};

type LegacySetting = { id: string; name: string; kind: string };
type LegacyStudent = {
  id: string;
  name: string;
  grade?: string;
  supportLevel?: string;
  transitionThreshold?: number;
  iep?: {
    genEdMinutesWeek?: number;
    spedMinutesWeek?: number;
    otMinutesWeek?: number;
    speechMinutesWeek?: number;
  };
};
type LegacyPara = {
  id: string;
  name: string;
  shiftStart?: number;
  shiftEnd?: number;
  lunch?: { lengthMin?: number; windowStart?: number; windowEnd?: number };
  maxConsecutiveMin?: number;
  maxDailyMin?: number;
  transitionThreshold?: number;
};
type LegacyBlock = {
  id: string;
  day: string;
  startSlot: number;
  endSlot: number;
  settingId: string;
  studentIds?: string[];
  paraIds?: string[];
  providerId?: string;
  label?: string;
};

export type LegacySave = {
  state?: {
    roster?: {
      students?: LegacyStudent[];
      paras?: LegacyPara[];
      settings?: LegacySetting[];
      providers?: string[];
    };
    appSettings?: { dayStart?: number; slotMinutes?: number };
    schedule?: { blocks?: Record<string, LegacyBlock> };
  };
};

export type Imported = {
  students: Person[];
  adults: Person[];
  stations: Station[];
  schedule: Schedule;
};

const KINDS: SettingKind[] = ["sped", "gen-ed", "ot", "speech", "lunch", "specials"];

function asKind(value: string): SettingKind {
  return (KINDS as string[]).includes(value) ? (value as SettingKind) : "gen-ed";
}

const EMOJI_FOR_KIND: Record<SettingKind, string> = {
  sped: "📚",
  "gen-ed": "🏫",
  ot: "🤸",
  speech: "🗣️",
  lunch: "🍎",
  specials: "🎵",
};

/** Pure conversion, so it can be tested without touching a browser. */
export function convertSpedScheduler(save: LegacySave): Imported {
  const roster = save.state?.roster ?? {};
  const dayStart = save.state?.appSettings?.dayStart ?? 8 * 60;
  const slotMinutes = save.state?.appSettings?.slotMinutes ?? 15;

  const students: Person[] = (roster.students ?? []).map((s) => ({
    id: s.id || uid(),
    name: s.name,
    kind: "student",
    photoId: null,
    photoUpdatedAt: null,
    plan: {
      grade: s.grade ?? "",
      supportLevel:
        s.supportLevel === "1:1" || s.supportLevel === "independent"
          ? s.supportLevel
          : "small-group",
      transitionThreshold: s.transitionThreshold ?? 4,
      iep: {
        genEdMinutesWeek: s.iep?.genEdMinutesWeek ?? 0,
        spedMinutesWeek: s.iep?.spedMinutesWeek ?? 0,
        otMinutesWeek: s.iep?.otMinutesWeek ?? 0,
        speechMinutesWeek: s.iep?.speechMinutesWeek ?? 0,
      },
    },
  }));

  const adults: Person[] = (roster.paras ?? []).map((p) => ({
    id: p.id || uid(),
    name: p.name,
    kind: "adult",
    photoId: null,
    photoUpdatedAt: null,
    rules: {
      shiftStart: toHHMM(p.shiftStart ?? 8 * 60),
      shiftEnd: toHHMM(p.shiftEnd ?? 15 * 60 + 30),
      lunchLengthMin: p.lunch?.lengthMin ?? 30,
      lunchWindowStart: toHHMM(p.lunch?.windowStart ?? 11 * 60),
      lunchWindowEnd: toHHMM(p.lunch?.windowEnd ?? 13 * 60 + 30),
      maxConsecutiveMin: p.maxConsecutiveMin ?? 180,
      maxDailyMin: p.maxDailyMin ?? 420,
      transitionThreshold: p.transitionThreshold ?? 6,
    },
  }));

  const stations: Station[] = (roster.settings ?? []).map((s, i) => {
    const kind = asKind(s.kind);
    return {
      id: s.id || uid(),
      name: s.name,
      emoji: EMOJI_FOR_KIND[kind],
      activity: "",
      colorKey: nextColor(i) as ColorKey,
      kind,
      inRoom: defaultInRoom(kind),
      defaultLeaderId: null,
      photoId: null,
      photoUpdatedAt: null,
    };
  });

  const legacyBlocks = Object.values(save.state?.schedule?.blocks ?? {});
  const slotToTime = (slot: number) => toHHMM(dayStart + slot * slotMinutes);

  /*
   * The scheduler stored one row per day. The same block repeated across days is
   * merged back into a single entry with several weekdays, which is how it is
   * edited here and stops Monday-to-Friday reading as five separate things.
   */
  const merged = new Map<string, { block: LegacyBlock; weekdays: Weekday[] }>();
  for (const b of legacyBlocks) {
    const weekday = DAY_TO_WEEKDAY[b.day];
    if (!weekday) continue;
    const key = [
      b.settingId,
      b.startSlot,
      b.endSlot,
      [...(b.studentIds ?? [])].sort().join(","),
      [...(b.paraIds ?? [])].sort().join(","),
      b.providerId ?? "",
      b.label ?? "",
    ].join("|");
    const existing = merged.get(key);
    if (existing) existing.weekdays.push(weekday);
    else merged.set(key, { block: b, weekdays: [weekday] });
  }

  const blocks = [...merged.values()].map(({ block, weekdays }) => ({
    id: block.id || uid(),
    studentIds: block.studentIds ?? [],
    stationId: block.settingId || null,
    leaderIds: block.paraIds ?? [],
    providerId: block.providerId ?? null,
    label: block.label ?? "",
    start: slotToTime(block.startSlot),
    end: slotToTime(block.endSlot),
    weekdays: weekdays.sort((a, b) => a - b),
  }));

  return {
    students,
    adults,
    stations,
    schedule: { blocks, providers: roster.providers ?? [] },
  };
}

/** True when there is a scheduler save sitting in this browser to import. */
export function hasSpedSchedulerSave(): boolean {
  try {
    return localStorage.getItem(SPED_SCHEDULER_KEY) !== null;
  } catch {
    return false;
  }
}

export function readSpedScheduler(): Imported | null {
  try {
    const raw = localStorage.getItem(SPED_SCHEDULER_KEY);
    if (!raw) return null;
    return convertSpedScheduler(JSON.parse(raw) as LegacySave);
  } catch {
    return null;
  }
}

/** For pasting a save exported from another device. */
export function importFromText(text: string): Imported {
  const parsed = JSON.parse(text) as LegacySave;
  if (!parsed?.state?.roster) {
    throw new Error("That does not look like a SpEd Scheduler save.");
  }
  return convertSpedScheduler(parsed);
}

export { ALL_WEEKDAYS };
