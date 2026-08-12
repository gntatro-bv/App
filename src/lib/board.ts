/**
 * Laying today's schedule out as a grid.
 *
 * Students merge their days differently — one kid sits in Specials from
 * 11:00 to 12:00 while another has four separate 15-minute blocks in the
 * same hour. Keying rows off the block's time *string* gives every one of
 * those its own row, so the board fills with holes. These helpers put
 * everything on one shared axis instead.
 */

/**
 * "11:00–12:00" → minutes from midnight. The school day is 8:40–3:45, so
 * a bare hour under 8 is afternoon. Returns null for anything unparseable
 * or backwards.
 */
export function parseRange(t: string): [number, number] | null {
  const parts = t.split(/[–-]/);
  if (parts.length !== 2) return null;
  const one = (s: string): number | null => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
    if (!m) return null;
    const h = Number(m[1]);
    if (h < 1 || h > 12) return null;
    return (h < 8 ? h + 12 : h) * 60 + Number(m[2]);
  };
  const a = one(parts[0]);
  const b = one(parts[1]);
  return a === null || b === null || b <= a ? null : [a, b];
}

export function fmtTime(mins: number): string {
  const h = Math.floor(mins / 60);
  return `${h > 12 ? h - 12 : h}:${String(mins % 60).padStart(2, "0")}`;
}

/** One time row of a single para's day: what they run, and with whom. */
export interface OwnRow {
  time: string;
  from: number;
  groups: { activity: string; service?: string; students: string[] }[];
}

/** A child's stretch in one activity, after touching blocks are joined. */
interface Stretch {
  student: string;
  from: number;
  to: number;
  service?: string;
  activity: string;
}

/**
 * The activity without a leading routine flag. A restroom run is written
 * onto the front of the block it interrupts — "RR/Lunch" then "Lunch" is
 * one trip to lunch, not two things.
 */
const baseActivity = (a: string) => a.replace(/^RR\s*\/\s*/i, "").trim();

/**
 * Join a child's back-to-back blocks that are really the same thing.
 * Blocks arrive already merged where they are byte-identical, so what is
 * left to join is a stretch flagged on only one of its slots: a para
 * reads 12:30–1:00 at lunch better than 12:30–12:45 then 12:45–1:00.
 *
 * The comparison is deliberately narrow — same child, same service, same
 * activity once the routine flag is off, and touching end to end. Three
 * different gen-ed subjects in a row are three rows, not one.
 */
function joinStretches<
  B extends { time: string; student: string; activity: string; service?: string },
>(blocks: B[]): Stretch[] {
  const out: Stretch[] = [];
  const parsed = blocks
    .map((b) => ({ b, r: parseRange(b.time) }))
    .filter((x): x is { b: B; r: [number, number] } => x.r !== null)
    .sort((a, z) => a.r[0] - z.r[0]);
  for (const { b, r } of parsed) {
    const prev = out.find(
      (s) =>
        s.student === b.student &&
        s.service === b.service &&
        s.to === r[0] &&
        baseActivity(s.activity) === baseActivity(b.activity),
    );
    if (prev) {
      prev.to = r[1];
      // Keep whichever label carries the routine flag, so the restroom
      // run doesn't vanish when the two rows become one.
      if (b.activity.length > prev.activity.length) prev.activity = b.activity;
    } else {
      out.push({
        student: b.student,
        from: r[0],
        to: r[1],
        service: b.service,
        activity: b.activity,
      });
    }
  }
  return out;
}

/**
 * One para's own schedule, grouped by time instead of listed per child.
 * Two kids in the same Morning Meeting used to be two rows that repeated
 * the time; here the time is said once and the children gather under the
 * activity, which is how a para actually reads their day.
 */
export function ownSchedule<
  B extends { time: string; student: string; activity: string; service?: string },
>(blocks: B[]): OwnRow[] {
  const byTime = new Map<string, OwnRow>();
  for (const s of joinStretches(blocks)) {
    const time = `${fmtTime(s.from)}–${fmtTime(s.to)}`;
    const activity = s.activity;
    const row = byTime.get(time) ?? { time, from: s.from, groups: [] };
    const g = row.groups.find(
      (x) => x.activity === activity && x.service === s.service,
    );
    if (g) {
      if (!g.students.includes(s.student)) g.students.push(s.student);
    } else {
      row.groups.push({ activity, service: s.service, students: [s.student] });
    }
    byTime.set(time, row);
  }
  return [...byTime.values()].sort((a, b) => a.from - b.from);
}

/** A block on the board: the content, and how many rows it covers. */
export interface Placed<B> {
  blocks: B[];
  span: number;
}

export interface BoardLayout<B> {
  rows: { from: number; to: number }[];
  /**
   * column → row index → the cell that starts on that row, or null when a
   * block from an earlier row is still covering it (so the row renders no
   * `<td>` for that column). Missing entirely = an empty cell.
   */
  cells: Map<string, Map<number, Placed<B> | null>>;
}

/**
 * Every block start and end becomes a boundary; rows are the gaps between
 * consecutive boundaries; a block spans the rows it covers. Rows that no
 * block touches never appear, so the axis stays as coarse as the data.
 */
export function layoutBoard<B extends { time: string }>(
  blocks: B[],
  cols: string[],
  /** Which column a block belongs in — students on the board, staff on
   *  the para page's "Everyone" table. */
  colOf: (b: B) => string,
): BoardLayout<B> {
  const parsed = blocks
    .map((b) => ({ b, r: parseRange(b.time) }))
    .filter((x): x is { b: B; r: [number, number] } => x.r !== null);
  const bounds = [...new Set(parsed.flatMap((x) => x.r))].sort((a, b) => a - b);
  const rows = bounds
    .slice(0, -1)
    .map((from, i) => ({ from, to: bounds[i + 1] }));

  const cells = new Map<string, Map<number, Placed<B> | null>>();
  for (const col of cols) {
    const mine = new Map<number, Placed<B> | null>();
    // Which start-row owns each row, so two blocks over the same stretch
    // stack in the cell already there instead of colliding with it.
    const owner = new Map<number, number>();
    for (const { b, r } of parsed.filter((x) => colOf(x.b) === col)) {
      const start = bounds.indexOf(r[0]);
      const end = bounds.indexOf(r[1]);
      if (start < 0 || end <= start) continue;
      const held = owner.get(start);
      if (held !== undefined) {
        mine.get(held)?.blocks.push(b);
        continue;
      }
      mine.set(start, { blocks: [b], span: end - start });
      for (let i = start; i < end; i++) {
        owner.set(i, start);
        if (i > start) mine.set(i, null);
      }
    }
    cells.set(col, mine);
  }
  return { rows, cells };
}
