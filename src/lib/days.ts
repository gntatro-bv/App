import type { DayKey } from "../types";
import { DAYS } from "../types";

/** Today's weekday as a DayKey; weekends fall back to Monday. */
export function todayDayKey(): DayKey {
  const idx = new Date().getDay(); // 0 = Sun … 6 = Sat
  return idx >= 1 && idx <= 5 ? DAYS[idx - 1].key : "mon";
}

export function dayLabel(day: DayKey): string {
  return DAYS.find((d) => d.key === day)?.label ?? day;
}

export function todayISO(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Short "when logged" label, e.g. "Jul 9, 2:35 PM". Empty if unknown. */
export function fmtWhen(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** Mon–Sun ISO dates of the week containing `iso` (so weekend logs
 * still count toward that week's tally). */
export function schoolWeekOf(iso: string): string[] {
  const [y, m, d] = iso.split("-").map(Number);
  const base = new Date(y, m - 1, d);
  const wd = base.getDay();
  base.setDate(base.getDate() - (wd === 0 ? 6 : wd - 1)); // to Monday
  const p = (n: number) => String(n).padStart(2, "0");
  return [0, 1, 2, 3, 4, 5, 6].map((i) => {
    const x = new Date(base);
    x.setDate(x.getDate() + i);
    return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`;
  });
}

/** The concrete date a plan's DayKey falls on, from its weekOf date. */
export function dateForDay(weekOfISO: string, day: DayKey): string {
  const [y, m, d] = weekOfISO.split("-").map(Number);
  const base = new Date(y, m - 1, d);
  // Monday of weekOf's week (weekend weekOf rolls to next Monday).
  const wd = base.getDay(); // 0 Sun … 6 Sat
  const toMonday = wd === 0 ? 1 : wd === 6 ? 2 : 1 - wd;
  base.setDate(base.getDate() + toMonday);
  base.setDate(base.getDate() + DAYS.findIndex((x) => x.key === day));
  const p = (n: number) => String(n).padStart(2, "0");
  return `${base.getFullYear()}-${p(base.getMonth() + 1)}-${p(base.getDate())}`;
}

/**
 * "13:05" (what <input type="time"> gives) → "1:05 PM", which is how the
 * rest of the app writes times. Blank in, blank out.
 */
export function clockLabel(t?: string): string {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return t;
  const ampm = h < 12 ? "AM" : "PM";
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${ampm}`;
}
