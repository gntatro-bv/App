import type { DayKey, MasterSchedule, ScheduleCell } from "../types";
import { SLOT_COUNT } from "../types";
import type { AwayRules, ClassStaff, ClassStudent } from "./rotations";
import { DEFAULT_AWAY_RULES, slotRange } from "./rotations";
import type { RoomScheduleBlock, RoomState } from "./sync";
import { serviceLabel } from "./colors";

/**
 * Blocks are pushed carrying the service's LABEL, because that is what
 * the para page prints. The away rules are keyed by the service itself,
 * so the label has to be read back — otherwise a linked screen would put
 * every speech pull-out in the room.
 */
const keyOfLabel = new Map(
  Object.entries(serviceLabel).map(([key, label]) => [label, key]),
);

/**
 * Everything the morning meeting and the rotation screen need, from
 * whichever side of the link they happen to be on.
 *
 * On the laptop this is built straight out of the store. On a classroom
 * device it is built out of the room the teacher pushed. Both screens
 * only ever see this shape, so there is one morning meeting and one
 * rotation board rather than a copy of each for the shared page.
 */
export interface ClassData {
  date: string;
  day: DayKey;
  students: ClassStudent[];
  staff: ClassStaff[];
  schedule: MasterSchedule;
  /** Marked out for the day: they are not expected. */
  absentIds: string[];
  /** Signed themselves in this morning. Everyone else is simply not in
   * yet — which is not the same as being away, and nothing downstream
   * treats it as such. */
  presentIds: string[];
  specialsDay?: string;
  panels: Record<string, boolean>;
  /** What counts as out of the room. Travels with the room so a linked
   * screen sorts the groups the same way the laptop does. */
  rules: AwayRules;
  photos: Record<string, string>;
  signIn: (studentId: string) => void;
  setAway: (studentId: string, away: boolean) => void;
  /**
   * Set when this screen is not the teacher's own. Children can still
   * sign themselves in from it — that is the whole point of a screen by
   * the door — but nobody can mark anyone away, which is the decision
   * that belongs to an adult. The string says so on the page.
   */
  signInOnly?: string;
}

/** Which slots a merged block label like "8:40–9:00" covers. */
export function slotSpan(label: string): [number, number] | null {
  const parts = label.split(/[–-]/);
  if (parts.length < 2) return null;
  const at = (t: string): number => {
    const m = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(t);
    if (!m) return -1;
    const h = Number(m[1]);
    return (h < 8 ? h + 12 : h) * 60 + Number(m[2]);
  };
  const from = at(parts[0]);
  const to = at(parts[1]);
  if (from < 0 || to < 0) return null;
  let a = -1;
  let b = -1;
  for (let i = 0; i < SLOT_COUNT; i++) {
    const [s, e] = slotRange(i);
    if (s === from) a = i;
    if (e === to) b = i;
  }
  return a >= 0 && b >= a ? [a, b + 1] : null;
}

/**
 * Turn the pushed schedule back into a day grid.
 *
 * The room carries merged blocks with names in them, because that is
 * what the para page and the board want to print. Unrolling them back
 * into slots means `rotationAt` groups a linked room exactly as it
 * groups the teacher's own week — one implementation, not two that can
 * drift.
 */
export function roomToSchedule(
  blocks: RoomScheduleBlock[],
  idOfStudent: Map<string, string>,
  day: DayKey,
  idOfStaff: Record<string, string> = {},
): MasterSchedule {
  const grid: Record<string, (ScheduleCell | null)[]> = {};
  for (const b of blocks) {
    const id = idOfStudent.get(b.student);
    const span = slotSpan(b.time);
    if (!id || !span) continue;
    const row = (grid[id] ??= Array(SLOT_COUNT).fill(null));
    for (let i = span[0]; i < span[1]; i++)
      row[i] = {
        activity: b.activity,
        // Staff travel as names. Where the room says which id each name
        // belongs to, use that — it is how an adult's sealed photograph
        // is found. Older rooms have no map and the name serves.
        staffId: b.staff ? (idOfStaff[b.staff] ?? b.staff) : undefined,
        service: b.service ? (keyOfLabel.get(b.service) ?? b.service) : "",
      } as ScheduleCell;
  }
  return { [day]: grid } as MasterSchedule;
}

export function roomStaff(room: RoomState): ClassStaff[] {
  const ids = room.schedule?.staffIds ?? {};
  return Object.entries(room.schedule?.staffColors ?? {}).map(
    ([name, color]) => ({ id: ids[name] ?? name, name, color }),
  );
}

export function roomRules(room: RoomState): AwayRules {
  return room.awayRules ?? DEFAULT_AWAY_RULES;
}

export function roomStudents(room: RoomState): ClassStudent[] {
  return room.students.map((s) => ({ id: s.id, name: s.name }));
}
