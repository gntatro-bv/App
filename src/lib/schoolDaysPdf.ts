import type { SchoolCalendar } from "../types";
import { classDays } from "./scheduling";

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
const WEEKDAYS_LONG = [
  "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday",
];

const PAGE_W = 612;
const PAGE_H = 792;
const MARGIN = 54;
const ROW = 15;
const SIZE = 10;
const BOTTOM = 54;

function parts(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return { y, m, d, dow: new Date(y, m - 1, d).getDay() };
}

function longDay(iso: string): string {
  const { y, m, d, dow } = parts(iso);
  return `${WEEKDAYS[dow]}, ${MONTHS[m - 1].slice(0, 3)} ${d}, ${y}`;
}

/** Keep to printable ASCII and escape what PDF strings treat as syntax. */
function pdfText(s: string): string {
  return s
    .replace(/[^\x20-\x7e]/g, "?")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

/** The text of the PDF: a title line, then one table row per school day. */
export function schoolDaysPdf(calendar: SchoolCalendar, generatedOn: string): string {
  const days = classDays(calendar);
  const labels = calendar.rotationLabels;

  const summary =
    days.length > 0
      ? `${days.length} school days, ${longDay(days[0])} to ${longDay(days[days.length - 1])}`
      : "No school days in the term yet";

  // Columns: left edge of each, and its heading. Rotation only when there is one.
  const cols: { x: number; head: string }[] = [
    { x: MARGIN, head: "Day #" },
    { x: MARGIN + 60, head: "Date" },
    { x: MARGIN + 240, head: "Weekday" },
  ];
  if (labels.length) cols.push({ x: MARGIN + 360, head: "Rotation" });
  const right = PAGE_W - MARGIN;
  const PAD = 6;

  const pages: string[][] = [];
  let ops: string[] = [];
  let y = 0;
  let tableTop = 0;

  const text = (font: "F1" | "F2", size: number, x: number, yy: number, s: string) =>
    ops.push(`BT /${font} ${size} Tf ${x.toFixed(2)} ${yy.toFixed(2)} Td (${pdfText(s)}) Tj ET`);
  const hline = (yy: number) => ops.push(`${MARGIN} ${yy} m ${right} ${yy} l S`);

  // Close the current page's table: verticals down to the last row drawn.
  const closeTable = () => {
    for (const x of [...cols.map((c) => c.x), right]) {
      ops.push(`${x} ${tableTop} m ${x} ${y} l S`);
    }
  };

  const newPage = () => {
    if (pages.length) closeTable();
    ops = ["0.5 w 0.6 G"];
    pages.push(ops);
    y = PAGE_H - MARGIN;
    if (pages.length === 1) {
      text("F2", 18, MARGIN, y - 14, "School Days");
      text("F1", 11, MARGIN, y - 34, summary);
      y -= 50;
    }
    tableTop = y;
    ops.push(`0.92 g ${MARGIN} ${y - ROW} ${right - MARGIN} ${ROW} re f 0 g`);
    hline(y);
    for (const c of cols) text("F2", SIZE, c.x + PAD, y - ROW + 4, c.head);
    y -= ROW;
    hline(y);
  };

  newPage();
  days.forEach((iso, i) => {
    if (y - ROW < BOTTOM) newPage();
    const { y: yr, m, d, dow } = parts(iso);
    const cells = [String(i + 1), `${MONTHS[m - 1]} ${d}, ${yr}`, WEEKDAYS_LONG[dow]];
    if (labels.length) cells.push(labels[i % labels.length]);
    cells.forEach((c, k) => text("F1", SIZE, cols[k].x + PAD, y - ROW + 4, c));
    y -= ROW;
    hline(y);
  });
  closeTable();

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
