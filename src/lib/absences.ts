import type { WeeklyPlan } from "../types";
import { DAYS } from "../types";
import { dateForDay } from "./days";

/** dateISO → student ids marked absent that day (union across plans). */
export function absentMapFromPlans(
  plans: WeeklyPlan[],
): Record<string, string[]> {
  const map: Record<string, Set<string>> = {};
  for (const p of plans) {
    if (!p.weekOf || !p.absences) continue;
    for (const d of DAYS) {
      const ids = p.absences[d.key] ?? [];
      if (ids.length === 0) continue;
      const date = dateForDay(p.weekOf, d.key);
      const set = (map[date] ??= new Set());
      for (const id of ids) set.add(id);
    }
  }
  return Object.fromEntries(
    Object.entries(map).map(([k, v]) => [k, [...v]]),
  );
}

/**
 * Who is out on a date, from both places it can be recorded: the weekly
 * plan's absence chips, and the morning-meeting attendance screen.
 *
 * Attendance is keyed by date rather than by plan because the screen has
 * to work on a morning when no plan exists for the week — which is most
 * mornings. The two are unioned rather than one winning, so marking a
 * child out in either place is enough.
 */
export function absentIdsOn(
  date: string,
  plans: WeeklyPlan[],
  attendance: Record<string, string[]> = {},
): string[] {
  const fromPlans = absentMapFromPlans(plans)[date] ?? [];
  return [...new Set([...fromPlans, ...(attendance[date] ?? [])])];
}

/** Both sources merged into one date → ids map. */
export function absentMapAll(
  plans: WeeklyPlan[],
  attendance: Record<string, string[]> = {},
): Record<string, string[]> {
  const map = absentMapFromPlans(plans);
  for (const [date, ids] of Object.entries(attendance))
    map[date] = [...new Set([...(map[date] ?? []), ...ids])];
  return map;
}
