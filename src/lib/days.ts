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
