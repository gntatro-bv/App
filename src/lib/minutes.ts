import type { MasterSchedule, Service, Student } from "../types";
import { DAYS, SERVICES, slotMinutes } from "../types";

export type MinutesByService = Record<Service, number>;

export function zeroMinutes(): MinutesByService {
  return {
    sped: 0,
    genEd: 0,
    genEdNS: 0,
    speech: 0,
    ot: 0,
    pt: 0,
    extra: 0,
  };
}

/** Weekly scheduled minutes per service for one student (Mon–Fri). */
export function scheduledMinutes(
  schedule: MasterSchedule,
  studentId: string,
): MinutesByService {
  const total = zeroMinutes();
  for (const d of DAYS) {
    const slots = schedule[d.key]?.[studentId] ?? [];
    slots.forEach((cell, i) => {
      if (cell?.service && !cell.absent) total[cell.service] += slotMinutes(i);
    });
  }
  return total;
}

/** Scheduled minutes per service for one student on a single day. */
export function scheduledMinutesForDay(
  schedule: MasterSchedule,
  studentId: string,
  day: keyof MasterSchedule,
): MinutesByService {
  const total = zeroMinutes();
  (schedule[day]?.[studentId] ?? []).forEach((cell, i) => {
    if (cell?.service && !cell.absent) total[cell.service] += slotMinutes(i);
  });
  return total;
}

/**
 * How close a service is to its required weekly minutes:
 * "ok" = met, or short by no more than 5 minutes a day;
 * "close" = short by no more than 15 minutes a day;
 * "short" = further behind than that.
 */
export type MinutesStanding = "ok" | "close" | "short";

/** A week is five school days, so the daily allowances scale by 5. */
export const CLOSE_TOLERANCE = 15 * 5; // 75 min
export const OK_TOLERANCE = 5 * 5; // 25 min

export function standingFor(delta: number): MinutesStanding {
  if (delta >= -OK_TOLERANCE) return "ok";
  if (delta >= -CLOSE_TOLERANCE) return "close";
  return "short";
}

export interface MinutesRow {
  student: Student;
  scheduled: MinutesByService;
  delta: MinutesByService;
  /** Per-service standing; services with no target are always "ok". */
  standing: Record<Service, MinutesStanding>;
  /** The worst standing across this student's services. */
  worst: MinutesStanding;
  /** true when any service with a nonzero target is under-scheduled */
  short: boolean;
}

export function minutesDashboard(
  students: Student[],
  schedule: MasterSchedule,
): MinutesRow[] {
  return students.map((student) => {
    const scheduled = scheduledMinutes(schedule, student.id);
    const delta = zeroMinutes();
    const standing = {} as Record<Service, MinutesStanding>;
    let worst: MinutesStanding = "ok";
    let short = false;
    for (const s of SERVICES) {
      const target = student.targets[s.key] ?? 0;
      delta[s.key] = scheduled[s.key] - target;
      standing[s.key] = target > 0 ? standingFor(delta[s.key]) : "ok";
      if (standing[s.key] === "short") worst = "short";
      else if (standing[s.key] === "close" && worst === "ok") worst = "close";
      if (target > 0 && delta[s.key] < 0) short = true;
    }
    return { student, scheduled, delta, standing, worst, short };
  });
}
