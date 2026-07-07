/**
 * Parse uploaded school-calendar files into no-school-day entries.
 * CSV: one date per line, optional reason — "2026-11-26, Thanksgiving".
 *      Accepts YYYY-MM-DD or M/D/YYYY. A header row is skipped.
 * ICS: minimal — every VEVENT's DTSTART (all-day or datetime) becomes a
 *      no-school day titled by SUMMARY. Multi-day events (DTEND) expand.
 */

function normalizeDate(raw: string): string | null {
  const s = raw.trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
  m = s.match(/^(\d{4})(\d{2})(\d{2})/); // ICS compact form
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return null;
}

function addDays(iso: string, n: number): string {
  const [y, mo, d] = iso.split("-").map(Number);
  const dt = new Date(y, mo - 1, d + n);
  const p = (x: number) => String(x).padStart(2, "0");
  return `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())}`;
}

export function parseCalendarCSV(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const [d, ...rest] = line.split(",");
    const iso = normalizeDate(d);
    if (!iso) continue; // header or junk line
    out[iso] = rest.join(",").trim() || "No school";
  }
  return out;
}

export function parseCalendarICS(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  // Unfold continuation lines, then walk VEVENTs.
  const unfolded = text.replace(/\r?\n[ \t]/g, "");
  const events = unfolded.split("BEGIN:VEVENT").slice(1);
  for (const ev of events) {
    const start = ev.match(/DTSTART[^:]*:(\S+)/)?.[1];
    const end = ev.match(/DTEND[^:]*:(\S+)/)?.[1];
    const summary = ev.match(/SUMMARY[^:]*:(.*)/)?.[1]?.trim() || "No school";
    const startISO = start ? normalizeDate(start) : null;
    if (!startISO) continue;
    // DTEND in ICS is exclusive for all-day events.
    const endISO = end ? normalizeDate(end) : null;
    let d = startISO;
    const stop = endISO && endISO > startISO ? endISO : addDays(startISO, 1);
    while (d < stop) {
      out[d] = summary;
      d = addDays(d, 1);
    }
  }
  return out;
}

export function parseCalendarFile(
  name: string,
  text: string,
): Record<string, string> {
  return name.toLowerCase().endsWith(".ics")
    ? parseCalendarICS(text)
    : parseCalendarCSV(text);
}
