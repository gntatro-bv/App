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

export function absentIdsOn(date: string, plans: WeeklyPlan[]): string[] {
  return absentMapFromPlans(plans)[date] ?? [];
}
