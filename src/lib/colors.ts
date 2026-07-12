import type {
  CellStyle,
  Course,
  ScheduleCell,
  Service,
  SessionType,
  StaffMember,
  Student,
} from "../types";

/** Speech (SLP), OT, and PT blocks are always this color. */
export const RELATED_SERVICE_COLOR = "#ff9900";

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
  speech: "Speech",
  ot: "OT",
  pt: "PT",
  "": "—",
};

export const sessionColor: Record<SessionType, string> = {
  reading: "bg-blue-200 text-slate-900",
  writing: "bg-purple-200 text-slate-900",
  math: "bg-rose-200 text-slate-900",
  sel: "bg-yellow-100 text-slate-900",
  transition: "bg-violet-100 text-slate-900",
  para: "bg-green-200 text-slate-900",
  independent: "bg-white text-slate-900",
};

export const sessionSwatch: Record<SessionType, string> = {
  reading: "bg-blue-200",
  writing: "bg-purple-200",
  math: "bg-rose-200",
  sel: "bg-yellow-100",
  transition: "bg-violet-100",
  para: "bg-green-200",
  independent: "bg-white border border-slate-300",
};

/**
 * Banner/chip look for a course: one kid → that kid's color; more than
 * one kid → diagonal stripes of every assigned kid's color (kids with
 * no color yet stripe grey); no kid assigned → the session-type color.
 */
export function courseLook(
  course: Course,
  students: Student[],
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
  return { className: sessionColor[course.type] };
}

export const cellStyleClass: Record<CellStyle, string> = {
  normal: "bg-white",
  pullout: "bg-orange-300",
  unavailable: "bg-slate-300",
};
