import type {
  Course,
  ScheduleCell,
  Service,
  SessionTypeDef,
  StaffMember,
  Student,
} from "../types";

/** Speech (SLP), OT, and PT blocks are always this color. */
export const RELATED_SERVICE_COLOR = "#ff9900";

/** Readable text color for a given background hex (dark on light). */
export function textOn(bg: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(bg);
  if (!m) return "#0f172a";
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255,
    g = (n >> 8) & 255,
    b = n & 255;
  // relative luminance
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? "#0f172a" : "#ffffff";
}

/** Absent blocks are always dark grey (white text). */
export const ABSENT_COLOR = "#4b5563";

const RELATED: ReadonlySet<string> = new Set(["speech", "ot", "pt"]);

/**
 * Schedule cell background: absent = dark grey; related services
 * (SLP/OT/PT) = orange; everything else is colored by the person
 * covering the block. No person assigned = white.
 */
export function scheduleCellColor(
  cell: ScheduleCell | null | undefined,
  staff: StaffMember[],
): string {
  if (!cell) return "#ffffff";
  if (cell.absent) return ABSENT_COLOR;
  if (RELATED.has(cell.service)) return RELATED_SERVICE_COLOR;
  const person = cell.staffId
    ? staff.find((s) => s.id === cell.staffId)
    : undefined;
  return person?.color ?? "#ffffff";
}


export const serviceLabel: Record<Service | "", string> = {
  sped: "INT-R",
  genEd: "Gen Ed",
  genEdNS: "Gen Ed (No Support)",
  speech: "Speech/Language",
  ot: "OT",
  pt: "PT",
  extra: "Extracurricular",
  "": "—",
};

/** Colors for the built-in subjects, used when a stored row references a
 * type that's no longer in the editable Session Key. */
const DEFAULT_SESSION_HEX: Record<string, string> = {
  reading: "#bfdbfe",
  writing: "#e9d5ff",
  math: "#fecdd3",
  sel: "#fef9c3",
  transition: "#ede9fe",
  para: "#bbf7d0",
  independent: "#ffffff",
};

/** Row tint for a session type: the teacher's Session Key first, then the
 * built-in defaults, then white. */
export function sessionHex(type: string, defs: SessionTypeDef[]): string {
  return (
    defs.find((d) => d.id === type)?.color ??
    DEFAULT_SESSION_HEX[type] ??
    "#ffffff"
  );
}

/**
 * Banner/chip look for a course: one kid → that kid's color; more than
 * one kid → diagonal stripes of every assigned kid's color (kids with
 * no color yet stripe grey); no kid assigned → the session-type color.
 */
export function courseLook(
  course: Course,
  students: Student[],
  types: SessionTypeDef[],
): { className: string; style?: { background: string } } {
  if (course.studentIds.length > 1) {
    const colors = course.studentIds.map(
      (id) => students.find((s) => s.id === id)?.color ?? "#e2e8f0",
    );
    const SEG = 10; // px per stripe
    const stops = colors
      .map((c, i) => `${c} ${i * SEG}px, ${c} ${(i + 1) * SEG}px`)
      .join(", ");
    return {
      className: "text-slate-900",
      style: { background: `repeating-linear-gradient(135deg, ${stops})` },
    };
  }
  const st = students.find((s) => s.id === course.studentIds[0]);
  if (st?.color) {
    return { className: "text-slate-900", style: { background: st.color } };
  }
  return {
    className: "text-slate-900",
    style: { background: sessionHex(course.type, types) },
  };
}

