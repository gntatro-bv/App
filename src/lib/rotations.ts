import type { DayKey, MasterSchedule, ScheduleCell } from "../types";
import { SLOT_COUNT } from "../types";
import { MORSE_SEED } from "./morseSeed";
import { RELATED, RELATED_SERVICE_COLOR } from "./colors";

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

/** One thing an adult is running: an activity, its children, and its own
 *  start and end — which need not match the others on the same card. */
export interface RotationPart {
  key: string;
  activity: string;
  /** Second line: the service, when there is one. */
  service?: string;
  members: RotationMember[];
  /** Slot the block started on and the one after it ends. */
  from: number;
  to: number;
}

/**
 * A card on the rotation screen: ONE adult, and everything they are
 * running at this minute.
 *
 * An adult with two children on two different tasks is one card split in
 * two, not two cards — on a wall you look for the person first, and two
 * cards under the same name read as two groups that do not exist.
 */
export interface RotationGroup {
  /** Stable across a rotation so React keeps the card. */
  key: string;
  staff?: ClassStaff;
  parts: RotationPart[];
  /** Everyone across the parts, for sorting and for the away column. */
  members: RotationMember[];
  /** The card's colour: the related-service orange where it applies,
   * otherwise the covering adult's own — the same precedence the
   * Program Schedule paints its cells with. */
  color: string;
  /** Earliest start and earliest end across the parts: the end is when
   * something on this card changes. */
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

  // First pass: one part per adult + activity. Two adults running the
  // same activity are two parts, which is what a rotation is.
  const parts = new Map<
    string,
    RotationPart & { staffId?: string; color: string; away: boolean }
  >();
  for (const st of roster) {
    if (out.has(st.id)) continue;
    const cell = schedule[day]?.[st.id]?.[slot];
    if (!cell || cell.absent) continue;
    const activity = cell.activity ?? "";
    if (!activity.trim()) continue;
    const service = cell.service || undefined;
    const key = `${cell.staffId ?? "none"}|${activity}|${service ?? ""}`;
    const found = parts.get(key);
    if (found) {
      found.members.push({ id: st.id, name: st.name });
      continue;
    }
    const person = cell.staffId ? staffById.get(cell.staffId) : undefined;
    parts.set(key, {
      key,
      activity,
      service,
      members: [{ id: st.id, name: st.name }],
      from: slot,
      to: slot + 1,
      staffId: cell.staffId,
      // Speech, OT and PT are the schedule's orange wherever they appear,
      // ahead of whoever is covering — the same precedence
      // scheduleCellColor uses, so the two screens agree.
      color: RELATED.has(service ?? "")
        ? RELATED_SERVICE_COLOR
        : (person?.color ?? "#475569"),
      away: isAway(cell, rules),
    });
  }

  for (const p of parts.values())
    p.to = runsTo(
      schedule,
      day,
      p.members.map((m) => m.id),
      slot,
      p.activity,
      p.staffId,
    );

  // Second pass: everything one adult is running becomes one card. The
  // colour is part of the key so a speech pull-out never gets folded in
  // with an adult's other work and lose its orange.
  const cards = new Map<string, RotationGroup>();
  for (const p of parts.values()) {
    const key = `${p.staffId ?? `none:${p.activity}`}|${p.color}|${p.away}`;
    const part: RotationPart = {
      key: p.key,
      activity: p.activity,
      service: p.service,
      members: p.members,
      from: p.from,
      to: p.to,
    };
    const found = cards.get(key);
    if (found) {
      found.parts.push(part);
      found.members.push(...p.members);
      // The card changes when its FIRST part does, so that is the end
      // the countdown has to follow.
      found.to = Math.min(found.to, p.to);
      found.from = Math.min(found.from, p.from);
      continue;
    }
    cards.set(key, {
      key,
      staff: p.staffId ? staffById.get(p.staffId) : undefined,
      parts: [part],
      members: [...p.members],
      color: p.color,
      from: p.from,
      to: p.to,
      away: p.away,
    });
  }

  const all = [...cards.values()];
  for (const c of all)
    c.parts.sort((a, b) => a.activity.localeCompare(b.activity));
  const bySize = (a: RotationGroup, b: RotationGroup) =>
    b.members.length - a.members.length ||
    (a.parts[0]?.activity ?? "").localeCompare(b.parts[0]?.activity ?? "");

  return {
    slot,
    here: all.filter((g) => !g.away).sort(bySize),
    away: all.filter((g) => g.away).sort(bySize),
    absent: roster
      .filter((s) => out.has(s.id))
      .map((s) => ({ id: s.id, name: s.name })),
    // The countdown follows whichever card changes first, so the screen
    // never sits past a transition.
    endsAt: all.length
      ? Math.min(...all.map((g) => slotRange(g.to - 1)[1]))
      : slotRange(slot)[1],
  };
}
