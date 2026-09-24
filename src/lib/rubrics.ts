import type {
  GoalDef,
  RubricCategory,
  RubricDef,
  RubricResponse,
  RubricRound,
  RubricRoundItem,
  Student,
} from "../types";

/**
 * Rubrics: asking other adults what a child looks like in their room.
 *
 * Everything here is arithmetic over the responses a round collected. It
 * is deliberately separate from the score paths: a rubric average is an
 * opinion several people formed, and the app is careful never to let it
 * pass as a score the teacher took — see `rubricPoints`.
 */

/** The default scale. Four levels, named for what an adult can see. */
export const DEFAULT_LEVELS = [
  "Not yet",
  "With prompting",
  "Usually",
  "Independent",
];

export const MIN_LEVELS = 3;
export const MAX_LEVELS = 6;

/** A fresh rubric for a goal that has just been given one. */
export function newRubric(): RubricDef {
  return { levels: [...DEFAULT_LEVELS], categories: [] };
}

/** Grow or trim a scale, keeping the labels that survive and naming any
 * new column rather than leaving a blank header. */
export function setLevelCount(def: RubricDef, n: number): string[] {
  const want = Math.max(MIN_LEVELS, Math.min(MAX_LEVELS, n));
  const next = def.levels.slice(0, want);
  while (next.length < want) next.push(`Level ${next.length + 1}`);
  return next;
}

/**
 * Resize the scale, cells and all.
 *
 * On a written-out rubric every category holds one description per
 * level, so a scale that grows or shrinks without taking the cells with
 * it leaves a row whose words no longer line up with the columns —
 * which is worse than a blank, because it still reads as an answer.
 */
export function resizeLevels(def: RubricDef, n: number): RubricDef {
  const levels = setLevelCount(def, n);
  return {
    ...def,
    levels,
    categories: def.categories.map((c) =>
      c.cells
        ? {
            ...c,
            cells: Array.from({ length: levels.length }, (_, i) => c.cells?.[i] ?? ""),
          }
        : c,
    ),
  };
}

/**
 * The words a rater sees for one box.
 *
 * A written-out rubric falls back to the shared level name wherever a
 * cell was left empty, so a half-finished rubric is still answerable
 * rather than offering a blank button.
 */
export function cellText(def: RubricDef, cat: RubricCategory, i: number): string {
  if (def.style === "cells") {
    const own = cat.cells?.[i]?.trim();
    if (own) return own;
  }
  return def.levels[i] ?? `Level ${i + 1}`;
}

/* ---------- the round's state ---------- */

/**
 * A round is open until the end of its due date, and then it is shut
 * until the teacher reopens it — that is the whole rule. Closing needs
 * nobody to press anything, which is the point: the date does it.
 */
export function roundOpen(round: RubricRound, today: string): boolean {
  if (round.closedAt) return false;
  return today <= round.due;
}

export type RoundState = "open" | "due-today" | "past-due" | "closed";

export function roundState(round: RubricRound, today: string): RoundState {
  if (round.closedAt) return "closed";
  if (today > round.due) return "past-due";
  if (today === round.due) return "due-today";
  return "open";
}

/** The date a round's answers count as collected on: when it shut, or
 * the day it was due. Used to date the mark on the goal. */
export function collectedOn(round: RubricRound): string {
  return round.closedAt ? round.closedAt.slice(0, 10) : round.due;
}

/** Who this round asks about this child. */
export function ratersFor(round: RubricRound, item: RubricRoundItem): string[] {
  const picked = item.raters?.filter((r) => round.raters.includes(r));
  return picked && picked.length ? picked : round.raters;
}

/** The children one named rater is being asked about. */
export function itemsForRater(
  round: RubricRound,
  rater: string,
): RubricRoundItem[] {
  return round.items.filter((it) => ratersFor(round, it).includes(rater));
}

/* ---------- the responses ---------- */

const keyOf = (r: RubricResponse) =>
  `${r.roundId}|${r.studentId}|${r.goalId}|${r.categoryId}|${r.rater}`;

/**
 * The current answer for each rater/category, newest wins.
 *
 * Responses are append-only because several people answer at once and
 * nobody should overwrite anybody: a change of mind is a newer row.
 */
export function latest(responses: RubricResponse[]): RubricResponse[] {
  const best = new Map<string, RubricResponse>();
  for (const r of responses) {
    const k = keyOf(r);
    const had = best.get(k);
    if (!had || r.at > had.at) best.set(k, r);
  }
  return [...best.values()];
}

export function responsesFor(
  responses: RubricResponse[],
  roundId: string,
  studentId: string,
  goalId: string,
): RubricResponse[] {
  return latest(responses).filter(
    (r) =>
      r.roundId === roundId &&
      r.studentId === studentId &&
      r.goalId === goalId,
  );
}

export interface CategoryStat {
  avg: number;
  n: number;
  low: number;
  high: number;
  /** True when the raters did not agree within one level — the thing
   * worth reading a rubric for. */
  split: boolean;
}

export interface RubricResult {
  /** categoryId → what the raters said. Categories nobody answered are
   * absent, not zero. */
  byCategory: Record<string, CategoryStat>;
  /** Mean of the category averages, so a category three people answered
   * does not outweigh one that two did. Null when nothing came in. */
  overall: number | null;
  /** Where that sits on this rubric's scale, 0–100. Level 1 is 0, the
   * top level is 100 — a 2 of 4 and a 3 of 6 are both 33. */
  pct: number | null;
  levels: number;
  /** rater → their own mean across the categories they answered. */
  byRater: Record<string, number>;
  /** rater → categoryId → the level they actually gave, so the table can
   * show the answers behind an average rather than only the average. */
  rawByRater: Record<string, Record<string, number>>;
  /** What the raters wrote, newest words per rater. */
  comments: { rater: string; text: string }[];
  answered: string[];
  /** Asked and still silent. */
  missing: string[];
}

export function scoreRound(
  round: RubricRound,
  item: RubricRoundItem,
  def: RubricDef,
  responses: RubricResponse[],
): RubricResult {
  const mine = responsesFor(responses, round.id, item.studentId, item.goalId);
  const levels = def.levels.length;
  const byCategory: Record<string, CategoryStat> = {};
  for (const cat of def.categories) {
    const vals = mine
      .filter((r) => r.categoryId === cat.id)
      .map((r) => r.value)
      .filter((v) => Number.isFinite(v) && v >= 1);
    if (!vals.length) continue;
    const sum = vals.reduce((a, b) => a + b, 0);
    const low = Math.min(...vals);
    const high = Math.max(...vals);
    byCategory[cat.id] = {
      avg: round2(sum / vals.length),
      n: vals.length,
      low,
      high,
      split: high - low > 1,
    };
  }
  const cats = Object.values(byCategory);
  const overall = cats.length
    ? round2(cats.reduce((a, c) => a + c.avg, 0) / cats.length)
    : null;

  const byRater: Record<string, number> = {};
  const rawByRater: Record<string, Record<string, number>> = {};
  const comments: { rater: string; text: string }[] = [];
  for (const name of new Set(mine.map((r) => r.rater))) {
    const rows = mine.filter((r) => r.rater === name);
    const vals = rows.map((r) => r.value);
    if (vals.length)
      byRater[name] = round2(vals.reduce((a, b) => a + b, 0) / vals.length);
    rawByRater[name] = Object.fromEntries(
      rows.map((r) => [r.categoryId, r.value]),
    );
    // A rater's comment rides on every row they wrote, so the newest row
    // carries the newest words.
    const newest = rows.reduce((a, b) => (b.at > a.at ? b : a));
    if (newest.comment) comments.push({ rater: name, text: newest.comment });
  }
  const asked = ratersFor(round, item);
  const answered = asked.filter((n) => n in byRater);
  return {
    byCategory,
    overall,
    pct: overall === null ? null : pctOfScale(overall, levels),
    levels,
    byRater,
    rawByRater,
    comments,
    answered,
    missing: asked.filter((n) => !(n in byRater)),
  };
}

/** Level 1 is the floor, the top level is 100 — so a 3-point and a
 * 6-point rubric can be read side by side without pretending they are
 * the same scale. */
export function pctOfScale(avg: number, levels: number): number {
  if (levels < 2) return 0;
  return Math.round(((avg - 1) / (levels - 1)) * 1000) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/* ---------- what the goal's graph shows ---------- */

export interface RubricPoint {
  date: string;
  /** The rubric average as a fraction of its own scale, put on the
   * goal's scale so it can be drawn beside the goal's own data. */
  value: number;
  /** The honest numbers, for the tooltip. */
  avg: number;
  levels: number;
  pct: number;
  raters: number;
  roundName: string;
  roundId: string;
}

/**
 * Rubric averages for one goal, ready to draw.
 *
 * They are returned separately from `student.data` and never merged into
 * it. A rubric average is what other adults think, on a scale of their
 * own; the goal's data is what was measured. Mixing them would quietly
 * change every percentage, trend and assessment count in the app — so
 * the graph draws them as their own mark instead.
 *
 * Only rounds that have closed contribute: a round still open is a
 * half-collected opinion, and a point that moves as answers trickle in
 * is not a data point.
 */
export function rubricPoints(
  rounds: RubricRound[],
  responses: RubricResponse[],
  student: Student,
  goal: GoalDef,
  today: string,
): RubricPoint[] {
  if (!goal.rubric) return [];
  const out: RubricPoint[] = [];
  for (const round of rounds) {
    if (roundOpen(round, today)) continue;
    const item = round.items.find(
      (it) => it.studentId === student.id && it.goalId === goal.id,
    );
    if (!item) continue;
    const res = scoreRound(round, item, goal.rubric, responses);
    if (res.overall === null || res.pct === null) continue;
    out.push({
      date: collectedOn(round),
      value: Math.round((res.pct / 100) * goal.max * 10) / 10,
      avg: res.overall,
      levels: res.levels,
      pct: res.pct,
      raters: res.answered.length,
      roundName: round.name,
      roundId: round.id,
    });
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : 1));
}

/* ---------- how a response travels ---------- */

/**
 * Rubric answers ride the entries table rather than a table of their
 * own: it is already append-only, already insert-only under the room's
 * policy, and already pulled by the teacher's sync — so a rubric costs
 * no new plumbing and no new poll. The goal id namespaces them the way
 * routine check-offs use `pt:<itemId>`, and an id nothing recognises is
 * ignored by every other reader.
 */
export function rubricGoalId(
  roundId: string,
  goalId: string,
  categoryId: string,
): string {
  return `rubric:${roundId}:${goalId}:${categoryId}`;
}

export function parseRubricGoalId(
  id: string,
): { roundId: string; goalId: string; categoryId: string } | null {
  const m = /^rubric:([^:]+):([^:]+):(.+)$/.exec(id);
  return m ? { roundId: m[1], goalId: m[2], categoryId: m[3] } : null;
}

/**
 * What the raters' copy of a round depends on.
 *
 * Everything the link shows comes from the pushed row, so a round
 * reopened (or renamed, or given another child) on the laptop is still
 * the old one to anyone holding the link until it is sent again. The
 * card compares this against `sentMark` and says so — the same trick
 * `scheduleSync` uses to notice a board that has gone stale.
 */
export function roundMark(round: RubricRound, rubrics = ""): string {
  return JSON.stringify([
    rubrics,
    round.name,
    round.due,
    round.closedAt ?? "",
    round.code ?? "",
    round.note ?? "",
    round.raters,
    round.items.map((i) => [i.studentId, i.goalId, i.raters ?? []]),
  ]);
}

/** A four-digit code to send with the link. */
export function newCode(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}
