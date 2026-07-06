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
