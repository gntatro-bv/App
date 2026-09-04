/**
 * How a list of goals is ordered.
 *
 * The same three modes are offered to the teacher and to the paras, but
 * as two independent settings: a para wants "what needs doing next",
 * while the teacher is often working down their own list.
 */
export type GoalOrder = "entered" | "leastRecent" | "fewestSamples";

export const GOAL_ORDERS: { key: GoalOrder; label: string; hint: string }[] = [
  {
    key: "entered",
    label: "The order I entered them",
    hint: "Your own list order, unchanged.",
  },
  {
    key: "leastRecent",
    label: "Least recently scored on top",
    hint: "Whatever has gone longest without a score comes first.",
  },
  {
    key: "fewestSamples",
    label: "Fewest samples on top",
    hint: "Whatever has the least data in the last 30 days comes first.",
  },
];

/** The window "fewest samples" counts over. */
export const SAMPLE_WINDOW_DAYS = 30;

/** ISO date `SAMPLE_WINDOW_DAYS` before `today`, inclusive of that day. */
export function windowStart(today: string): string {
  const d = new Date(`${today}T12:00:00`);
  d.setDate(d.getDate() - (SAMPLE_WINDOW_DAYS - 1));
  return d.toISOString().slice(0, 10);
}

/**
 * How many scores a goal has collected inside the window. Counts dates,
 * not values: a re-score on the same day is still one sample of that day.
 */
export function recentSamples(
  data: Record<string, number> | undefined,
  today: string,
): number {
  if (!data) return 0;
  const from = windowStart(today);
  let n = 0;
  for (const d of Object.keys(data)) if (d >= from && d <= today) n++;
  return n;
}

/** What the sort needs to know about one goal. */
export interface GoalStats {
  /** ISO of the last score, or "" for never — "" sorts first, which is
   * what we want: a goal never scored is the most overdue there is. */
  last: string;
  /** Scores inside the window. */
  samples: number;
}

/**
 * Order goals by the chosen mode.
 *
 * Each mode breaks its own ties with the other measure — among goals
 * last scored on the same day, the one with least data comes first, and
 * vice versa — then falls back to the entered order so the list is
 * stable and nothing jumps about between renders.
 */
export function sortGoals<T>(
  goals: T[],
  mode: GoalOrder,
  stats: (g: T) => GoalStats,
): T[] {
  if (mode === "entered") return [...goals];
  const keyed = goals.map((g, i) => ({ g, i, s: stats(g) }));
  keyed.sort((a, b) => {
    if (mode === "leastRecent") {
      const byLast = a.s.last.localeCompare(b.s.last);
      if (byLast) return byLast;
      if (a.s.samples !== b.s.samples) return a.s.samples - b.s.samples;
    } else {
      if (a.s.samples !== b.s.samples) return a.s.samples - b.s.samples;
      const byLast = a.s.last.localeCompare(b.s.last);
      if (byLast) return byLast;
    }
    return a.i - b.i;
  });
  return keyed.map((k) => k.g);
}
