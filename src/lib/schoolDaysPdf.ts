import type { SchoolCalendar } from "../types";
import { classDays, sessionDays } from "./scheduling";

/*
 * A one-click PDF of every school day, written by hand rather than through
 * a PDF library: it is only text in the two built-in Helvetica faces, and
 * that much of the format fits on a page. Dates are spelled out in fixed
 * English so every character stays inside the standard font's encoding.
 */

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const PAGE_W = 612;
const PAGE_H = 792;
const MARGIN = 48;
const COLS = 2;
const COL_W = (PAGE_W - MARGIN * 2) / COLS;
const LINE = 13;
const SIZE = 10;
const BOTTOM = 56;

type Entry =
  | { kind: "heading"; text: string }
  | { kind: "month"; text: string }
  | { kind: "day"; n: number; date: string; rotation: string };

function parts(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return { y, m, d, dow: new Date(y, m - 1, d).getDay() };
}

function longDay(iso: string): string {
  const { y, m, d, dow } = parts(iso);
  return `${WEEKDAYS[dow]}, ${MONTHS[m - 1].slice(0, 3)} ${d}, ${y}`;
}

function shortDay(iso: string): string {
  const { m, d, dow } = parts(iso);
  return `${WEEKDAYS[dow]}  ${MONTHS[m - 1].slice(0, 3)} ${d}`;
}

/** Keep to printable ASCII and escape what PDF strings treat as syntax. */
function pdfText(s: string): string {
  return s
    .replace(/[^\x20-\x7e]/g, "?")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function monthEntries(days: string[], rotate: (i: number) => string): Entry[] {
  const out: Entry[] = [];
  let month = "";
  days.forEach((iso, i) => {
    const { y, m } = parts(iso);
    const label = `${MONTHS[m - 1]} ${y}`;
    if (label !== month) {
      month = label;
      out.push({ kind: "month", text: label });
    }
    out.push({ kind: "day", n: i + 1, date: iso, rotation: rotate(i) });
  });
  return out;
}

/** The text of the PDF: title, term summary, then every school day by month. */
export function schoolDaysPdf(calendar: SchoolCalendar, generatedOn: string): string {
  const term = classDays(calendar);
  const termSet = new Set(term);
  const esy = sessionDays(calendar).filter((d) => !termSet.has(d));
  const labels = calendar.rotationLabels;
  const rotate = (i: number) => (labels.length ? labels[i % labels.length] : "");

  const entries: Entry[] = monthEntries(term, rotate);
  if (esy.length > 0) {
    entries.push({ kind: "heading", text: `Extended School Year (${esy.length} days)` });
    entries.push(...monthEntries(esy, () => ""));
  }

  const summary =
    term.length > 0
      ? `${term.length} school days, ${longDay(term[0])} to ${longDay(term[term.length - 1])}`
      : "No school days in the term yet";

  // Lay entries into columns, page by page. A month or section heading is
  // never left alone at the foot of a column.
  const pages: string[][] = [];
  let ops: string[] = [];
  let col = 0;
  let top = 0;
  let y = 0;

  const text = (font: "F1" | "F2", size: number, x: number, yy: number, s: string) =>
    ops.push(`BT /${font} ${size} Tf ${x.toFixed(2)} ${yy.toFixed(2)} Td (${pdfText(s)}) Tj ET`);

  const newPage = () => {
    ops = [];
    pages.push(ops);
    col = 0;
    if (pages.length === 1) {
      text("F2", 18, MARGIN, PAGE_H - MARGIN - 4, "School Days");
      text("F1", 11, MARGIN, PAGE_H - MARGIN - 24, summary);
      top = PAGE_H - MARGIN - 52;
    } else {
      top = PAGE_H - MARGIN;
    }
    y = top;
  };

  const room = (lines: number) => y - LINE * (lines - 1) >= BOTTOM;
  const advance = (lines: number) => {
    if (room(lines)) return;
    if (col + 1 < COLS) {
      col += 1;
      y = top;
    } else {
      newPage();
    }
  };

  newPage();
  for (const e of entries) {
    if (e.kind === "day") {
      advance(1);
      const cx = MARGIN + col * COL_W;
      const num = String(e.n);
      // Right-align the day number; Helvetica digits are all 0.556 em wide.
      text("F1", SIZE, cx + 24 - num.length * 0.556 * SIZE, y, num);
      text("F1", SIZE, cx + 34, y, shortDay(e.date));
      if (e.rotation) text("F2", SIZE, cx + 120, y, e.rotation);
      y -= LINE;
    } else {
      const gap = y === top ? 0 : LINE * 0.6;
      y -= gap;
      advance(2);
      const cx = MARGIN + col * COL_W;
      text("F2", e.kind === "heading" ? 12 : 11, cx, y, e.text);
      y -= LINE + 2;
    }
  }

  // Assemble the file. Every byte is ASCII, so string length is byte offset.
  const objects: string[] = [];
  const pageIds: number[] = [];
  const fontRegular = 3;
  const fontBold = 4;
  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[fontRegular] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
  objects[fontBold] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";
  pages.forEach((pageOps, i) => {
    const footer = `BT /F1 8 Tf ${MARGIN} 30 Td (${pdfText(
      `Page ${i + 1} of ${pages.length}  -  generated ${longDay(generatedOn)}`,
    )}) Tj ET`;
    const stream = [...pageOps, footer].join("\n");
    const contentId = objects.length + 1;
    const pageId = contentId + 1;
    objects[contentId] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
    objects[pageId] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] ` +
      `/Resources << /Font << /F1 ${fontRegular} 0 R /F2 ${fontBold} 0 R >> >> /Contents ${contentId} 0 R >>`;
    pageIds.push(pageId);
  });
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;

  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (let id = 1; id < objects.length; id++) {
    offsets[id] = out.length;
    out += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xref = out.length;
  out += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id++) {
    out += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  }
  out += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return out;
}

/** Build the PDF and hand it to the browser as a download. */
export function downloadSchoolDaysPdf(calendar: SchoolCalendar, today: string): void {
  const blob = new Blob([schoolDaysPdf(calendar, today)], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `school-days-${calendar.termStart.slice(0, 4)}-${calendar.termEnd.slice(0, 4)}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
