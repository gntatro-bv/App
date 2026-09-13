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

/** Lunch, specials and related services happen somewhere else. */
function isAway(cell: ScheduleCell): boolean {
  const a = String(cell.activity ?? "").toLowerCase();
  if (cell.service && ["speech", "ot", "pt"].includes(cell.service)) return true;
  if (cell.service === "extra") return true;
  return /special|lunch|music|art|gym|p\.?e\.?|library/.test(a);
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
  }: {
    students: ClassStudent[];
    staff: ClassStaff[];
    schedule: MasterSchedule;
    absentIds: string[];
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
      away: isAway(cell),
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
