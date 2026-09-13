export function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export function fromIso(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function dayName(iso: string): string {
  return fromIso(iso).toLocaleDateString(undefined, { weekday: "long" });
}

export function monthName(iso: string): string {
  return fromIso(iso).toLocaleDateString(undefined, { month: "long" });
}

export function dayOfMonth(iso: string): number {
  return fromIso(iso).getDate();
}

export function longDate(iso: string): string {
  return fromIso(iso).toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

/** Weekdays from `from` up to and including `to`. Used for the school-day counter. */
export function weekdaysBetween(from: string, to: string): number {
  if (from > to) return 0;
  let count = 0;
  const end = fromIso(to);
  const cur = fromIso(from);
  while (cur <= end) {
    const dow = cur.getDay();
    if (dow !== 0 && dow !== 6) count += 1;
    cur.setDate(cur.getDate() + 1);
  }
  return count;
}

export function formatStamp(iso: string | null): string {
  if (!iso) return "never";
  return new Date(iso).toLocaleString();
}
