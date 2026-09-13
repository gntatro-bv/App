import type { DayKey, MasterSchedule, ScheduleCell } from "../types";
import { SLOT_COUNT } from "../types";
import { MORSE_SEED } from "./morseSeed";

/**
 * The classroom screen: what is happening right now, as groups.
 *
 * A group is whoever shares an adult and an activity at this moment —
 * worked out from the schedule rather than maintained separately, so
 * there is nothing extra to keep in step. The colour of a card is the
 * covering adult's colour, which is the same language the board and the
 * printed sheet already use.
 */

export interface RotationMember {
  id: string;
  name: string;
}

/** The classroom screens run either off the teacher's own store or off a
 * room pulled down a link, and those two carry different amounts of a
 * person. Only these fields are ever used, so both fit. */
export interface ClassStudent {
  id: string;
  name: string;
  archived?: boolean;
}

export interface ClassStaff {
  id: string;
  name: string;
  color: string;
}

export interface RotationGroup {
  /** Stable across a rotation so React keeps the card. */
  key: string;
  activity: string;
  /** Second line: the service, when there is one. */
  service?: string;
  staff?: ClassStaff;
  members: RotationMember[];
  /** Slot the block started on and the one after it ends. */
  from: number;
  to: number;
  /** Out of the room: lunch, specials, or a related-service pull-out. */
  away: boolean;
}

export interface RotationView {
  slot: number;
  /** Groups in the room, biggest first so the eye lands on the main one. */
  here: RotationGroup[];
  /** Groups and individuals who are elsewhere. */
  away: RotationGroup[];
  absent: RotationMember[];
  /** Minutes and seconds until the earliest group changes. */
  endsAt: number;
}

/** Slot covering a wall-clock time, or -1 outside the school day. */
export function slotAt(now: Date): number {
  const mins = now.getHours() * 60 + now.getMinutes();
  for (let i = 0; i < SLOT_COUNT; i++) {
    const [from, to] = slotRange(i);
    if (mins >= from && mins < to) return i;
  }
  return -1;
}

/** [startMinutes, endMinutes) for a slot, from the printed time labels. */
export function slotRange(slot: number): [number, number] {
  const label = MORSE_SEED.slotTimes[slot] ?? "";
  const parts = label.split("-");
  const parse = (t: string): number => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(t.trim());
    if (!m) return 0;
    const h = Number(m[1]);
    // The school day runs 8:40 to 3:45, so anything before 8 is afternoon.
    return (h < 8 ? h + 12 : h) * 60 + Number(m[2]);
  };
  return [parse(parts[0] ?? ""), parse(parts[1] ?? "")];
}

export function slotLabel(slot: number): string {
  return MORSE_SEED.slotTimes[slot] ?? "";
}

/** "13:05" as minutes → "1:05". */
export function clockOf(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")}`;
}

/**
 * What counts as being out of the room.
 *
 * A tag alone cannot decide it: in a real week "Gen Ed" covers both
 * Specials, which is down the corridor, and Morning Meeting, which is
 * not. So the tag sets the rule and the activity's own name overrides
 * it, which is the only arrangement that can separate those two.
 */
export interface AwayRules {
  /** Service tag → this child is out of the room while it runs. */
  tags: Record<string, boolean>;
  /** Activity names that are out of the room whatever their tag. */
  outWords: string[];
  /** And names that are in it whatever their tag — which is what makes
   * "Gen Ed is out of the room" usable without exiling Morning Meeting. */
  inWords: string[];
}

/** Exactly what the screen did before any of this was settable. */
export const DEFAULT_AWAY_RULES: AwayRules = {
  tags: {
    sped: false,
    genEd: false,
    genEdNS: false,
    speech: true,
    ot: true,
    pt: true,
    extra: true,
  },
  outWords: ["Specials", "Lunch", "Music", "Art", "Gym", "PE", "Library"],
  inWords: [],
};

/**
 * Whole words only, so "Art" does not catch "Reading Charts".
 *
 * Two passes, because one is not enough. The token stream splits on
 * punctuation ("RR/Lunch" → "rr lunch") and carries phrases, so a
 * multi-word entry like "Morning Meeting" matches in order. The token
 * SET also holds each word with its punctuation stripped ("P.E." →
 * "pe"), so a name and an entry that punctuate differently still meet.
 */
function named(activity: string, words: string[]): boolean {
  const stream: string[] = [];
  const parts = new Set<string>();
  for (const raw of activity.toLowerCase().split(/\s+/)) {
    const stripped = raw.replace(/[^a-z0-9]/g, "");
    if (stripped) parts.add(stripped);
    for (const piece of raw.split(/[^a-z0-9]+/))
      if (piece) {
        stream.push(piece);
        parts.add(piece);
      }
  }
  const hay = ` ${stream.join(" ")} `;
  return words.some((w) => {
    const solid = w.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (solid.length === 0) return false;
    if (parts.has(solid)) return true;
    const phrase = w
      .toLowerCase()
      .split(/\s+/)
      .map((x) => x.replace(/[^a-z0-9]/g, ""))
      .filter(Boolean)
      .join(" ");
    return phrase.length > 0 && hay.includes(` ${phrase} `);
  });
}

export function isAway(
  cell: ScheduleCell,
  rules: AwayRules = DEFAULT_AWAY_RULES,
): boolean {
  const activity = String(cell.activity ?? "");
  // A name the teacher has pinned wins over the tag, and "stays in the
  // room" wins over "goes out" — the more specific answer of the two.
  if (named(activity, rules.inWords)) return false;
  if (named(activity, rules.outWords)) return true;
  return !!(cell.service && rules.tags[cell.service]);
}

/** How far a group's block runs on, so the countdown knows the end. */
function runsTo(
  schedule: MasterSchedule,
  day: DayKey,
  ids: string[],
  slot: number,
  activity: string,
  staffId?: string,
): number {
  let end = slot + 1;
  while (end < SLOT_COUNT) {
    const same = ids.every((id) => {
      const c = schedule[day]?.[id]?.[end];
      return (
        c &&
        !c.absent &&
        (c.activity ?? "") === activity &&
        (c.staffId ?? undefined) === staffId
      );
    });
    if (!same) break;
    end++;
  }
  return end;
}

export function rotationAt(
  {
    students,
    staff,
    schedule,
    absentIds,
    rules = DEFAULT_AWAY_RULES,
  }: {
    students: ClassStudent[];
    staff: ClassStaff[];
    schedule: MasterSchedule;
    absentIds: string[];
    rules?: AwayRules;
  },
  day: DayKey,
  slot: number,
): RotationView {
  const staffById = new Map(staff.map((p) => [p.id, p]));
  const roster = students.filter((s) => !s.archived);
  const out = new Set(absentIds);

  // Group by adult + activity. Two adults running the same activity are
  // two groups, which is what a rotation is.
  const groups = new Map<string, RotationGroup>();
  for (const st of roster) {
    if (out.has(st.id)) continue;
    const cell = schedule[day]?.[st.id]?.[slot];
    if (!cell || cell.absent) continue;
    const activity = cell.activity ?? "";
    if (!activity.trim()) continue;
    const key = `${cell.staffId ?? "none"}|${activity}`;
    const found = groups.get(key);
    if (found) {
      found.members.push({ id: st.id, name: st.name });
      continue;
    }
    groups.set(key, {
      key,
      activity,
      service: cell.service || undefined,
      staff: cell.staffId ? staffById.get(cell.staffId) : undefined,
      members: [{ id: st.id, name: st.name }],
      from: slot,
      to: slot + 1,
      away: isAway(cell, rules),
    });
  }

  for (const g of groups.values())
    g.to = runsTo(
      schedule,
      day,
      g.members.map((m) => m.id),
      slot,
      g.activity,
      g.staff?.id,
    );

  const all = [...groups.values()];
  const bySize = (a: RotationGroup, b: RotationGroup) =>
    b.members.length - a.members.length || a.activity.localeCompare(b.activity);

  return {
    slot,
    here: all.filter((g) => !g.away).sort(bySize),
    away: all.filter((g) => g.away).sort(bySize),
    absent: roster
      .filter((s) => out.has(s.id))
      .map((s) => ({ id: s.id, name: s.name })),
    // The countdown follows whichever group changes first, so the screen
    // never sits past a transition.
    endsAt: all.length
      ? Math.min(...all.map((g) => slotRange(g.to - 1)[1]))
      : slotRange(slot)[1],
  };
}
