import type {
  Block,
  Person,
  Schedule,
  SettingKind,
  Station,
  Weekday,
} from "../types";
import { WEEKDAYS, parseTime, runsOn } from "./schedule";

/*
 * Ported from the SpEd Scheduler's engine. Same ten checks, moved onto the
 * merged model: blocks carry wall-clock times and a list of weekdays rather than
 * slot indices and a single day, paras are just adults, and settings are the
 * stations the board already draws.
 *
 * Everything is opt-in. A student with no plan and an adult with no rules are
 * never warned about, so a teacher who only wants the board is not nagged about
 * paperwork they have not entered.
 */

export type WarningSeverity = "error" | "warn";

export type Warning = {
  id: string;
  kind:
    | "student-minutes"
    | "student-double-booked"
    | "student-support"
    | "student-transitions"
    | "adult-lunch"
    | "adult-double-booked"
    | "adult-consecutive"
    | "adult-daily-max"
    | "adult-transitions"
    | "provider-conflict";
  severity: WarningSeverity;
  message: string;
  personId?: string;
  weekday?: Weekday;
  blockIds?: string[];
};

export type Roster = { students: Person[]; adults: Person[] };

function durationOf(block: Block): number {
  const start = parseTime(block.start);
  const end = parseTime(block.end);
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return 0;
  return end - start;
}

function overlaps(a: Block, b: Block): boolean {
  const aStart = parseTime(a.start);
  const aEnd = parseTime(a.end);
  const bStart = parseTime(b.start);
  const bEnd = parseTime(b.end);
  if ([aStart, aEnd, bStart, bEnd].some(Number.isNaN)) return false;
  return aStart < bEnd && bStart < aEnd;
}

function byStart(a: Block, b: Block): number {
  return parseTime(a.start) - parseTime(b.start);
}

function dayName(weekday: Weekday): string {
  return WEEKDAYS.find((d) => d.key === weekday)?.label ?? String(weekday);
}

function kindOf(
  block: Block,
  stations: Map<string, Station>,
): SettingKind | null {
  return block.stationId ? (stations.get(block.stationId)?.kind ?? null) : null;
}

/** Blocks that run on a given weekday, in time order. */
function onDay(blocks: Block[], weekday: Weekday): Block[] {
  return blocks.filter((b) => runsOn(b, weekday)).sort(byStart);
}

const ALL_DAYS: Weekday[] = [1, 2, 3, 4, 5];

export function computeWarnings(
  schedule: Schedule,
  roster: Roster,
  stations: Station[],
): Warning[] {
  const byId = new Map(stations.map((s) => [s.id, s]));
  const ctx = { schedule, roster, stations: byId };
  return [
    ...studentMinutes(ctx),
    ...studentDoubleBooked(ctx),
    ...studentSupport(ctx),
    ...studentTransitions(ctx),
    ...adultLunch(ctx),
    ...adultDoubleBooked(ctx),
    ...adultConsecutive(ctx),
    ...adultDailyMax(ctx),
    ...adultTransitions(ctx),
    ...providerConflicts(ctx),
  ];
}

type Ctx = {
  schedule: Schedule;
  roster: Roster;
  stations: Map<string, Station>;
};

/** Weekly service minutes per bucket, counted across every day a block runs. */
export function studentMinuteTotals(
  schedule: Schedule,
  studentId: string,
  stations: Station[],
): Record<"gen-ed" | "sped" | "ot" | "speech", number> {
  const byId = new Map(stations.map((s) => [s.id, s]));
  const totals = { "gen-ed": 0, sped: 0, ot: 0, speech: 0 };
  for (const block of schedule.blocks) {
    if (!block.studentIds.includes(studentId)) continue;
    const kind = kindOf(block, byId);
    if (kind === "lunch" || kind === "specials" || kind === null) continue;
    // A block that runs Tue and Thu is counted twice — these are weekly totals.
    totals[kind] += durationOf(block) * block.weekdays.length;
  }
  return totals;
}

function studentMinutes({ schedule, roster, stations }: Ctx): Warning[] {
  const out: Warning[] = [];
  const stationList = [...stations.values()];

  for (const student of roster.students) {
    if (!student.plan) continue;
    const totals = studentMinuteTotals(schedule, student.id, stationList);
    const targets: [keyof typeof totals, number][] = [
      ["gen-ed", student.plan.iep.genEdMinutesWeek],
      ["sped", student.plan.iep.spedMinutesWeek],
      ["ot", student.plan.iep.otMinutesWeek],
      ["speech", student.plan.iep.speechMinutesWeek],
    ];
    for (const [bucket, target] of targets) {
      if (target === 0 && totals[bucket] === 0) continue;
      const delta = totals[bucket] - target;
      if (delta === 0) continue;
      const short = delta < 0;
      out.push({
        kind: "student-minutes",
        id: `sm_${student.id}_${bucket}`,
        severity: short ? "error" : "warn",
        personId: student.id,
        message: `${student.name}: ${bucket} ${short ? "short" : "over"} by ${Math.abs(delta)} min a week (have ${totals[bucket]}, target ${target})`,
      });
    }
  }
  return out;
}

function studentDoubleBooked({ schedule, roster }: Ctx): Warning[] {
  const out: Warning[] = [];
  for (const student of roster.students) {
    for (const weekday of ALL_DAYS) {
      const mine = onDay(
        schedule.blocks.filter((b) => b.studentIds.includes(student.id)),
        weekday,
      );
      for (let i = 0; i < mine.length; i += 1) {
        for (let j = i + 1; j < mine.length; j += 1) {
          if (!overlaps(mine[i], mine[j])) continue;
          out.push({
            kind: "student-double-booked",
            id: `sdb_${student.id}_${weekday}_${mine[i].id}_${mine[j].id}`,
            severity: "error",
            personId: student.id,
            weekday,
            blockIds: [mine[i].id, mine[j].id],
            message: `${student.name} is in two places at once on ${dayName(weekday)}`,
          });
        }
      }
    }
  }
  return out;
}

function studentSupport({ schedule, roster, stations }: Ctx): Warning[] {
  const out: Warning[] = [];
  for (const block of schedule.blocks) {
    const kind = kindOf(block, stations);
    // Therapy and lunch come with their own adult.
    if (kind === "ot" || kind === "speech" || kind === "lunch") continue;
    if (block.leaderIds.length > 0) continue;

    for (const studentId of block.studentIds) {
      const student = roster.students.find((s) => s.id === studentId);
      if (student?.plan?.supportLevel !== "1:1") continue;
      out.push({
        kind: "student-support",
        id: `ssupp_${block.id}_${studentId}`,
        severity: "error",
        personId: studentId,
        blockIds: [block.id],
        message: `${student.name} needs 1:1 but nobody is on that block`,
      });
    }
  }
  return out;
}

function countTransitions(blocks: Block[]): number {
  let count = 0;
  for (let i = 1; i < blocks.length; i += 1) {
    if (blocks[i].stationId !== blocks[i - 1].stationId) count += 1;
  }
  return count;
}

function studentTransitions({ schedule, roster }: Ctx): Warning[] {
  const out: Warning[] = [];
  for (const student of roster.students) {
    const threshold = student.plan?.transitionThreshold;
    if (threshold === undefined) continue;
    for (const weekday of ALL_DAYS) {
      const mine = onDay(
        schedule.blocks.filter((b) => b.studentIds.includes(student.id)),
        weekday,
      );
      const count = countTransitions(mine);
      if (count <= threshold) continue;
      out.push({
        kind: "student-transitions",
        id: `str_${student.id}_${weekday}`,
        severity: "warn",
        personId: student.id,
        weekday,
        message: `${student.name}: ${count} room changes on ${dayName(weekday)} (threshold ${threshold})`,
      });
    }
  }
  return out;
}

function adultBlocks(schedule: Schedule, adultId: string): Block[] {
  return schedule.blocks.filter((b) => b.leaderIds.includes(adultId));
}

function adultLunch({ schedule, roster, stations }: Ctx): Warning[] {
  const out: Warning[] = [];
  for (const adult of roster.adults) {
    const rules = adult.rules;
    if (!rules) continue;
    const windowStart = parseTime(rules.lunchWindowStart);
    const windowEnd = parseTime(rules.lunchWindowEnd);

    for (const weekday of ALL_DAYS) {
      const mine = onDay(adultBlocks(schedule, adult.id), weekday);
      if (mine.length === 0) continue; // Not working that day.

      const qualifies = mine.some((b) => {
        if (kindOf(b, stations) !== "lunch") return false;
        const start = parseTime(b.start);
        const end = parseTime(b.end);
        return (
          durationOf(b) >= rules.lunchLengthMin &&
          start >= windowStart &&
          end <= windowEnd
        );
      });
      if (qualifies) continue;

      out.push({
        kind: "adult-lunch",
        id: `alunch_${adult.id}_${weekday}`,
        severity: "error",
        personId: adult.id,
        weekday,
        message: `${adult.name}: no ${rules.lunchLengthMin} min lunch between ${rules.lunchWindowStart} and ${rules.lunchWindowEnd} on ${dayName(weekday)}`,
      });
    }
  }
  return out;
}

function adultDoubleBooked({ schedule, roster }: Ctx): Warning[] {
  const out: Warning[] = [];
  for (const adult of roster.adults) {
    for (const weekday of ALL_DAYS) {
      const mine = onDay(adultBlocks(schedule, adult.id), weekday);
      for (let i = 0; i < mine.length; i += 1) {
        for (let j = i + 1; j < mine.length; j += 1) {
          if (!overlaps(mine[i], mine[j])) continue;
          out.push({
            kind: "adult-double-booked",
            id: `adb_${adult.id}_${weekday}_${mine[i].id}_${mine[j].id}`,
            severity: "error",
            personId: adult.id,
            weekday,
            blockIds: [mine[i].id, mine[j].id],
            message: `${adult.name} is leading two blocks at once on ${dayName(weekday)}`,
          });
        }
      }
    }
  }
  return out;
}

function workingBlocks(
  schedule: Schedule,
  adultId: string,
  weekday: Weekday,
  stations: Map<string, Station>,
): Block[] {
  return onDay(adultBlocks(schedule, adultId), weekday).filter(
    (b) => kindOf(b, stations) !== "lunch",
  );
}

function adultConsecutive({ schedule, roster, stations }: Ctx): Warning[] {
  const out: Warning[] = [];
  for (const adult of roster.adults) {
    const limit = adult.rules?.maxConsecutiveMin;
    if (limit === undefined) continue;

    for (const weekday of ALL_DAYS) {
      const mine = workingBlocks(schedule, adult.id, weekday, stations);
      // Merge touching or overlapping blocks into runs.
      let runStart: number | null = null;
      let runEnd = 0;

      const closeRun = () => {
        if (runStart === null) return;
        const consecutive = runEnd - runStart;
        if (consecutive > limit) {
          out.push({
            kind: "adult-consecutive",
            id: `acons_${adult.id}_${weekday}_${runStart}`,
            severity: "warn",
            personId: adult.id,
            weekday,
            message: `${adult.name}: ${consecutive} min without a break on ${dayName(weekday)} (limit ${limit})`,
          });
        }
        runStart = null;
      };

      for (const block of mine) {
        const start = parseTime(block.start);
        const end = parseTime(block.end);
        if (Number.isNaN(start) || Number.isNaN(end)) continue;
        if (runStart === null) {
          runStart = start;
          runEnd = end;
        } else if (start <= runEnd) {
          runEnd = Math.max(runEnd, end);
        } else {
          closeRun();
          runStart = start;
          runEnd = end;
        }
      }
      closeRun();
    }
  }
  return out;
}

function adultDailyMax({ schedule, roster, stations }: Ctx): Warning[] {
  const out: Warning[] = [];
  for (const adult of roster.adults) {
    const limit = adult.rules?.maxDailyMin;
    if (limit === undefined) continue;

    for (const weekday of ALL_DAYS) {
      const worked = workingBlocks(schedule, adult.id, weekday, stations).reduce(
        (sum, b) => sum + durationOf(b),
        0,
      );
      if (worked <= limit) continue;
      out.push({
        kind: "adult-daily-max",
        id: `adm_${adult.id}_${weekday}`,
        severity: "warn",
        personId: adult.id,
        weekday,
        message: `${adult.name}: ${worked} min on ${dayName(weekday)} (limit ${limit})`,
      });
    }
  }
  return out;
}

function adultTransitions({ schedule, roster }: Ctx): Warning[] {
  const out: Warning[] = [];
  for (const adult of roster.adults) {
    const threshold = adult.rules?.transitionThreshold;
    if (threshold === undefined) continue;
    for (const weekday of ALL_DAYS) {
      const count = countTransitions(onDay(adultBlocks(schedule, adult.id), weekday));
      if (count <= threshold) continue;
      out.push({
        kind: "adult-transitions",
        id: `atr_${adult.id}_${weekday}`,
        severity: "warn",
        personId: adult.id,
        weekday,
        message: `${adult.name}: ${count} room changes on ${dayName(weekday)} (threshold ${threshold})`,
      });
    }
  }
  return out;
}

function providerConflicts({ schedule, stations }: Ctx): Warning[] {
  const out: Warning[] = [];
  for (const provider of schedule.providers) {
    for (const weekday of ALL_DAYS) {
      const mine = onDay(
        schedule.blocks.filter((b) => {
          const kind = kindOf(b, stations);
          return b.providerId === provider && (kind === "ot" || kind === "speech");
        }),
        weekday,
      );
      for (let i = 0; i < mine.length; i += 1) {
        for (let j = i + 1; j < mine.length; j += 1) {
          if (!overlaps(mine[i], mine[j])) continue;
          out.push({
            kind: "provider-conflict",
            id: `pc_${provider}_${weekday}_${mine[i].id}_${mine[j].id}`,
            severity: "error",
            weekday,
            blockIds: [mine[i].id, mine[j].id],
            message: `${provider} is booked twice on ${dayName(weekday)}`,
          });
        }
      }
    }
  }
  return out;
}

/** Worked, lunch and transitions for one adult on one day — for the day sheet. */
export function adultDayTotals(
  schedule: Schedule,
  adultId: string,
  weekday: Weekday,
  stations: Station[],
): { workedMin: number; lunchMin: number; transitions: number } {
  const byId = new Map(stations.map((s) => [s.id, s]));
  const mine = onDay(adultBlocks(schedule, adultId), weekday);
  let workedMin = 0;
  let lunchMin = 0;
  for (const block of mine) {
    if (kindOf(block, byId) === "lunch") lunchMin += durationOf(block);
    else workedMin += durationOf(block);
  }
  return { workedMin, lunchMin, transitions: countTransitions(mine) };
}
