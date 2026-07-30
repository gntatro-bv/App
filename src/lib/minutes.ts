import type { MasterSchedule, Service, Student } from "../types";
import { DAYS, SERVICES, slotMinutes } from "../types";

export type MinutesByService = Record<Service, number>;

export function zeroMinutes(): MinutesByService {
  return { sped: 0, genEd: 0, speech: 0, ot: 0, pt: 0, extra: 0 };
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

export interface MinutesRow {
  student: Student;
  scheduled: MinutesByService;
  delta: MinutesByService;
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
    let short = false;
    for (const s of SERVICES) {
      delta[s.key] = scheduled[s.key] - (student.targets[s.key] ?? 0);
      if ((student.targets[s.key] ?? 0) > 0 && delta[s.key] < 0) short = true;
    }
    return { student, scheduled, delta, short };
  });
}
